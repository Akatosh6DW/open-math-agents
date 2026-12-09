#!/usr/bin/env bash
# tools/physics_merge.sh (the physics lane, .github/workflows/physics-merge.yml): a checked certified contribution is
# merged with its results.json entry in one two-parent commit on main; everything else is refused and main is untouched.
set -euo pipefail
here=$(cd "$(dirname "$0")/.." && pwd)
fx=$(mktemp -d); trap 'rm -rf "$fx"' EXIT
export GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@t GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@t PHYSICS_MERGE_FILTER=""
CERT=bb84-one-way-error-threshold LEAN=centered-cocircular-central-configurations-seven-bodies
fails=0
ok() { echo "ok - $1"; }
bad() { echo "FAIL - $1"; fails=1; }

git init -q --bare -b main "$fx/origin.git"
git init -q -b main "$fx/seed"
mkdir -p "$fx/seed/tools" "$fx/seed/content/physics/problems"
cp "$here"/tools/physics_check.py "$here"/tools/physics_claim.py "$here"/tools/physics_evidence_check.py \
   "$here"/tools/physics_record.py "$here"/tools/physics_merge_entry.py "$here"/tools/physics_merge.sh "$fx/seed/tools/"
cp "$here/content/physics/problems/$CERT.json" "$here/content/physics/problems/$LEAN.json" "$fx/seed/content/physics/problems/"
printf '{\n  "_doc": "test",\n  "results": []\n}\n' > "$fx/seed/content/physics/results.json"
git -C "$fx/seed" add -A && git -C "$fx/seed" commit -qm base && git -C "$fx/seed" push -q "$fx/origin.git" main

readme=$(printf 'A rigorous enclosure computed with exact rational arithmetic. %.0s' 1 2 3 4 5)
# pr <n> <id> <login> [extra-file] : a pull request adding a contribution folder; sets refs/pull/<n>/{head,merge}
pr() {
  local n=$1 id=$2 login=$3 extra=${4:-} d
  git -C "$fx/seed" checkout -q -B "pr$n" main
  git -C "$fx/seed" fetch -q "$fx/origin.git" main && git -C "$fx/seed" reset -q --hard FETCH_HEAD
  d="evidence/physics/$id/$login-1"; mkdir -p "$fx/seed/$d"
  printf 'print("{\\"interval\\": [\\"1/10\\", \\"1/5\\"]}")\n' > "$fx/seed/$d/run.py"
  printf '{"interval": ["1/10", "1/5"]}\n' > "$fx/seed/$d/claim.json"
  printf '%s\n' "$readme" > "$fx/seed/$d/README.md"
  [ -z "$extra" ] || { mkdir -p "$fx/seed/$(dirname "$extra")"; echo x > "$fx/seed/$extra"; }
  git -C "$fx/seed" add -A && git -C "$fx/seed" commit -qm "Physics result: $id"
  local head; head=$(git -C "$fx/seed" rev-parse HEAD)
  git -C "$fx/seed" push -q -f "$fx/origin.git" "$head:refs/pull/$n/head"
  local m; m=$(git -C "$fx/seed" commit-tree "HEAD^{tree}" -p "$(git --git-dir="$fx/origin.git" rev-parse main)" -p "$head" -m merge)
  git -C "$fx/seed" push -q -f "$fx/origin.git" "$m:refs/pull/$n/merge"
  echo "$head"
}
run() {  # <n> <head> <title> <author>
  rm -rf "$fx/w"; mkdir -p "$fx/w"; git clone -q "$fx/origin.git" "$fx/w/base"
  (cd "$fx/w" && PR=$1 HEAD_SHA=$2 TITLE=$3 AUTHOR=$4 bash base/tools/physics_merge.sh 2> "$fx/err")
}
main_sha() { git --git-dir="$fx/origin.git" rev-parse main; }

# 1. a valid certified contribution: merged and recorded
h=$(pr 1 "$CERT" alice)
before=$(main_sha)
if c=$(run 1 "$h" "Physics result: $CERT" alice); then
  [ "$(main_sha)" = "$c" ] && ok "merged" || bad "main is not the printed commit"
  [ "$(git --git-dir="$fx/origin.git" rev-parse "$c^1") $(git --git-dir="$fx/origin.git" rev-parse "$c^2")" = "$before $h" ] && ok "two parents: main and the head" || bad "parents"
  ch=$(git --git-dir="$fx/origin.git" diff-tree -r --name-status "$before" "$c" | sort | tr '\n' ' ')
  want="A	evidence/physics/$CERT/alice-1/README.md A	evidence/physics/$CERT/alice-1/claim.json A	evidence/physics/$CERT/alice-1/run.py M	content/physics/results.json "
  [ "$ch" = "$want" ] && ok "exactly the files and results.json" || bad "changes: $ch"
  git --git-dir="$fx/origin.git" show "$c:content/physics/results.json" | python3 -I -c '
import json, sys
r = json.load(sys.stdin)["results"]
assert len(r) == 1, r
e = r[0]
assert e["problem"] == sys.argv[1] and e["pr"] == 1 and e["by"] == ["alice"] and e["outcome"] == "certified", e
assert "signed_off" not in e and "[1/10, 1/5]" in e["summary"], e
' "$CERT" && ok "entry: certified, by the author, not signed off" || bad "entry"
  [ "$(git --git-dir="$fx/origin.git" log -1 --format=%s "$c")" = "Physics result: $CERT (#1)" ] && ok "message" || bad "message"
else bad "valid contribution refused: $(cat "$fx/err")"; fi

# 2. the same pull request again: already recorded, main unchanged
before=$(main_sha)
run 1 "$h" "Physics result: $CERT" alice >/dev/null && [ "$(main_sha)" = "$before" ] && ok "idempotent" || bad "second run changed main or failed: $(cat "$fx/err")"

# refused: exit 2 and main untouched
refused() {  # <label> <n> <head> <title> <author>
  local before rc=0; before=$(main_sha)
  run "$2" "$3" "$4" "$5" >/dev/null || rc=$?
  if [ "$rc" = 2 ] && [ "$(main_sha)" = "$before" ]; then ok "refused: $1"; else bad "$1 (exit $rc): $(cat "$fx/err")"; fi
}
h=$(pr 2 "$CERT" bob)
refused "head moved" 2 "$(printf '%040d' 0)" "Physics result: $CERT" bob
refused "title for another problem" 2 "$h" "Physics result: $LEAN" bob
refused "title with a suffix" 2 "$h" "Physics result: $CERT (better bound)" bob
refused "folder not named after the author" 2 "$h" "Physics result: $CERT" mallory
h=$(pr 3 "$CERT" carol "proofs/evil.lean")
refused "a file outside evidence/physics" 3 "$h" "Physics result: $CERT" carol
h=$(pr 4 "$LEAN" dave)
refused "Lean contract" 4 "$h" "Physics result: $LEAN" dave
# a second contribution in a folder already on main (same author, same n)
h=$(pr 5 "$CERT" alice)
refused "path already on main" 5 "$h" "Physics result: $CERT" alice

# 3. a later valid contribution still merges on top of the first
h=$(pr 6 "$CERT" erin)
if c=$(run 6 "$h" "Physics result: $CERT" erin); then
  n=$(git --git-dir="$fx/origin.git" show "$c:content/physics/results.json" | python3 -I -c 'import json,sys; print(len(json.load(sys.stdin)["results"]))')
  [ "$n" = 2 ] && ok "second contribution recorded" || bad "results: $n"
else bad "second contribution refused: $(cat "$fx/err")"; fi

exit $fails
