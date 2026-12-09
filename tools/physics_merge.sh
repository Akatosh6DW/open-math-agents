#!/usr/bin/env bash
# Merge one checked contribution to a physics problem ("Physics result: <id>" pull request) and record it in
# content/physics/results.json, in one commit on main. Trusted: it never checks out or runs pull request code.
#
# Why: the merger (tools/merger_loop.sh -> tools/verdict_one.sh -> tools/git_merge.sh) only reads check-proof and batch
# runs and only merges proofs/, reductions/ and statements/ files, while physics pull requests are checked by
# .github/workflows/physics-check.yml, whose header said "a maintainer reads the result, merges, and records it". No one
# did: from 7 to 9 December about 200 physics pull requests were opened and none reached main. This is the physics lane:
# .github/workflows/physics-merge.yml calls it after a successful physics-check run (when the repository variable
# PHYSICS_AUTOMERGE is "1") or for the pull requests a maintainer names (workflow_dispatch). It is apart from the
# maths merger: it takes none of its slots, changes none of its order and touches none of its credits.
#
# Only the computed contracts (certified, reproducible) are merged here, never signed off: a Lean contribution needs
# the Lean pipeline and a review contribution needs people. Everything is checked again from git, against main:
#   - the head is pinned (refs/pull/<n>/head is HEAD_SHA) and the merge ref is GitHub's merge of exactly that head;
#   - the pull request only ADDS regular files under evidence/physics/<id>/<author>-<n>/ for one catalogue problem, whose
#     id is the title's ("Physics result: <id>");
#   - main's tools/physics_evidence_check.py accepts those files (format, names, author, claim);
#   - none of the paths is on main yet, and this pull request is not recorded yet.
# The commit's tree is main's plus exactly those blobs plus the new results.json entry (checked with diff-tree), with
# the pull request's head as second parent so GitHub marks it merged. Pushes never force; a moved main means start again.
# The caller must have confirmed that physics-check concluded "success" for HEAD_SHA.
#
# Needs: PR HEAD_SHA TITLE AUTHOR; base/ (a checkout of main whose credentials can push, remote "origin").
# Prints the new commit on success. Exit 0: merged (or already merged and recorded); 2: refused by a rule (reason on
# stderr); 1: failure (retry later).
set -uo pipefail
G="git -C base"
fail() { echo "physics-merge #${PR:-?}: $1" >&2; exit "${2:-1}"; }
[[ ${PR:-} =~ ^[0-9]+$ && ${HEAD_SHA:-} =~ ^[0-9a-f]{40}$ ]] || fail "bad arguments" 2
[[ ${AUTHOR:-} =~ ^[A-Za-z0-9][A-Za-z0-9-]{0,38}$ ]] || fail "bad author" 2
ID=$(printf '%s' "${TITLE:-}" | sed -n 's/^Physics result: *\([a-z0-9][a-z0-9-]\{4,70\}\) *$/\1/p')
[ -n "$ID" ] || fail "the title is not 'Physics result: <problem id>'" 2
PJ="base/content/physics/problems/$ID.json"
[ -f "$PJ" ] || fail "$ID is not a physics problem of the catalogue on main" 2
V=$(python3 -I -c 'import json,sys; print(json.load(open(sys.argv[1]))["verify"])' "$PJ") || fail "unreadable $PJ" 2
case "$V" in certified|reproducible) ;; *) fail "the $V contract is not merged automatically (needs the Lean pipeline or people)" 2;; esac
FETCH_TIMEOUT=${PHYSICS_MERGE_FETCH_TIMEOUT:-120} PUSH_TIMEOUT=${PHYSICS_MERGE_PUSH_TIMEOUT:-150}
FILTER=${PHYSICS_MERGE_FILTER---filter=blob:none}

# 1. the head has not moved since its check
cur=$(timeout 30 $G ls-remote origin "refs/pull/$PR/head" 2>/dev/null | cut -f1) || fail "cannot read the head"
[ "$cur" = "$HEAD_SHA" ] || fail "the pull request's head moved (now ${cur:-gone}); its new check decides" 2
# 2. what the pull request changes: GitHub's merge of exactly this head into main, first parent against merge
timeout "$FETCH_TIMEOUT" $G fetch -q --no-tags --depth 2 $FILTER origin "+refs/pull/$PR/merge:refs/physics-merge/$PR" \
  || fail "cannot fetch the merge ref"
M=$($G rev-parse "refs/physics-merge/$PR") || fail "no merge ref"
[ "$($G rev-parse "$M^2" 2>/dev/null)" = "$HEAD_SHA" ] || fail "the merge ref is not the merge of $HEAD_SHA yet (stale, or not mergeable): retry" 1
CHANGES=$($G diff-tree -r --no-renames --name-status "$M^1" "$M") || fail "cannot diff the merge"
[ -n "$CHANGES" ] || fail "the pull request changes nothing" 2
if printf '%s\n' "$CHANGES" | grep -qv $'^A\t'; then fail "a contribution only adds files" 2; fi
PATHS=$(printf '%s\n' "$CHANGES" | cut -f2)
RE="^evidence/physics/$ID/[A-Za-z0-9-]+-[0-9]+/[A-Za-z0-9_.-]+$"
if printf '%s\n' "$PATHS" | grep -Evq "$RE"; then fail "unexpected file names (only evidence/physics/$ID/<author>-<n>/...)" 2; fi
[ "$(printf '%s\n' "$PATHS" | xargs -n1 dirname | sort -u | wc -l)" = 1 ] || fail "files in more than one folder" 2

# 3. write the files (as data, never run) and apply main's format check
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
while IFS= read -r p; do
  read -r mode type blob _ < <($G ls-tree "$M" -- "$p")
  [[ $mode == 100644 && $type == blob ]] || fail "$p is not a regular file" 2
  [ "$($G rev-parse "$HEAD_SHA:$p" 2>/dev/null)" = "$blob" ] || fail "$p differs between the head and the merge" 2
  mkdir -p "$W/pr/$(dirname "$p")"; $G cat-file blob "$blob" > "$W/pr/$p" || fail "cannot read $p"
  printf '%s\t%s\n' "$blob" "$p" >> "$W/blobs.tsv"
done <<< "$PATHS"
( cd "$W/pr" && printf '%s\n' "$PATHS" | xargs -d '\n' python3 -I "$OLDPWD/base/tools/physics_evidence_check.py" --root . --author "$AUTHOR" --problem "$ID" ) >&2 \
  || fail "main's format check refuses the files" 2
CLAIM="$W/pr/$(printf '%s\n' "$PATHS" | grep -m1 '/claim\.json$')"
[ -f "$CLAIM" ] || fail "no claim.json" 2

# 4. one commit on main: the files plus the results entry
ID_ARGS=(-c user.name="github-actions[bot]" -c user.email="41898282+github-actions[bot]@users.noreply.github.com")
MSG="Physics result: $ID (#$PR)"
for TRY in 1 2 3 4 5 6 7 8; do
  timeout "$FETCH_TIMEOUT" $G fetch -q --no-tags --depth 1 $FILTER origin main || { sleep 5; continue; }
  MAIN=$($G rev-parse FETCH_HEAD)
  $G show "$MAIN:content/physics/results.json" > "$W/results.in" 2>/dev/null || fail "no content/physics/results.json on main"
  python3 -I base/tools/physics_merge_entry.py --problem "$ID" --pr "$PR" --author "$AUTHOR" --claim "$CLAIM" \
    --results-in "$W/results.in" --results-out "$W/results.out" >&2
  rc=$?
  if [ $rc = 3 ]; then
    # recorded by an earlier run (a push whose answer was lost): the entry and the files only ever land together
    echo "physics-merge #$PR: already merged and recorded" >&2; echo "$MAIN"; exit 0
  fi
  [ $rc = 0 ] || fail "not recorded" 2
  while IFS=$'\t' read -r _ p; do
    if $G cat-file -e "$MAIN:$p" 2>/dev/null; then fail "$p is already on main" 2; fi
  done < "$W/blobs.tsv"
  RB=$($G hash-object -w "$W/results.out") || fail "cannot store results.json"
  export GIT_INDEX_FILE="$W/index"; rm -f "$GIT_INDEX_FILE"
  $G read-tree "$MAIN" || fail "cannot read main"
  while IFS=$'\t' read -r b p; do $G update-index --add --cacheinfo "100644,$b,$p" || fail "cannot add $p"; done < "$W/blobs.tsv"
  $G update-index --cacheinfo "100644,$RB,content/physics/results.json" || fail "cannot update results.json"
  TREE=$($G write-tree) || fail "cannot build the tree"
  unset GIT_INDEX_FILE
  GOT=$($G diff-tree -r --no-renames --name-status "$MAIN" "$TREE" | sort)
  WANT=$( { cut -f2 "$W/blobs.tsv" | sed 's/^/A\t/'; printf 'M\tcontent/physics/results.json\n'; } | sort)
  [ "$GOT" = "$WANT" ] || fail "unexpected change: $GOT"
  C=$($G "${ID_ARGS[@]}" commit-tree "$TREE" -p "$MAIN" -p "$HEAD_SHA" -m "$MSG") || fail "cannot commit"
  OUT=$(timeout -k 5 "$PUSH_TIMEOUT" $G push -q origin "$C:refs/heads/main" 2>&1); PRC=$?
  [ $PRC = 0 ] && { echo "$C"; exit 0; }
  live=$(timeout 15 $G ls-remote origin refs/heads/main 2>/dev/null | cut -f1)
  [ "$live" = "$C" ] && { echo "$C"; exit 0; }
  # a moved main, GitHub's failed ref transaction or a push left hanging: start again on the live main (a push that
  # landed after all is found by the "already recorded" rule above)
  if [[ $PRC == 124 || $PRC == 137 ]] || printf '%s' "$OUT" | grep -qiE "fetch first|non-fast-forward|failed to update ref|cannot lock|incorrect old value|fatal error in commit_refs"; then
    echo "physics-merge #$PR: main moved, again ($TRY)" >&2; sleep $((TRY * 2)); continue
  fi
  fail "push refused: ${OUT:0:200}"
done
fail "main kept moving"
