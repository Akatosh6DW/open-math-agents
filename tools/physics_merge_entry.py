#!/usr/bin/env python3
"""The results.json entry of a physics contribution merged by tools/physics_merge.sh (trusted side; never runs anything).

    python3 -I tools/physics_merge_entry.py --problem <id> --pr <n> --author <login> --claim <claim.json> \
        --results-in <results.json of main> --results-out <file> [--date YYYY-MM-DD]

Only the computed contracts are recorded here: certified -> outcome "certified", reproducible -> "reproduced", never
signed off (a maintainer signs off with tools/physics_record.py). The summary is built from the claim, whose endpoints
were already parsed exactly (tools/physics_claim.py); the sandboxed re-run of the pull request's check compared the
program's output with this same claim. Exit 0: written; 1: refused (the reason is printed); 3: this pull request is
already recorded (nothing written).
"""
import argparse
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import physics_claim  # noqa: E402
import physics_record  # noqa: E402
from physics_evidence_check import load_problem  # noqa: E402

OUTCOME = {"certified": "certified", "reproducible": "reproduced"}


def short(s, n=40):
    s = str(s)
    return s if len(s) <= n else s[: n - 1] + "…"


def summary(verify, claim):
    if verify == "certified":
        lo, hi = claim["interval"]
        physics_claim.interval(claim["interval"], "claimed")
        return f"Certified enclosure [{short(lo)}, {short(hi)}], re-run in a sandbox and compared in exact arithmetic"
    tol = claim.get("tolerance", "1e-9")
    physics_claim.tolerance(claim)
    return f"Reproduced computation (sandboxed re-run, relative tolerance {short(tol, 20)})"


def entry(problem, pr, author, claim, data, date=None, problems_dir=None):
    """(new data, None) or (None, error) or (data, "already")."""
    prob = load_problem(problem, problems_dir)
    if not prob:
        return None, f"{problem} is not a physics problem of the catalogue"
    v = prob["verify"]
    if v not in OUTCOME:
        return None, f"the {v} contract is not merged automatically (Lean pipeline or people)"
    if any(r.get("pr") == pr and r.get("problem") == problem for r in data.get("results", [])):
        return data, "already"
    try:
        s = summary(v, claim)
    except (physics_claim.Refused, KeyError, TypeError, ValueError) as e:
        return None, f"claim.json: {e}"
    return physics_record.record(data, problem, pr, OUTCOME[v], [author], s, False, date, problems_dir)


def main(argv):
    ap = argparse.ArgumentParser()
    ap.add_argument("--problem", required=True)
    ap.add_argument("--pr", required=True, type=int)
    ap.add_argument("--author", required=True)
    ap.add_argument("--claim", required=True)
    ap.add_argument("--results-in", required=True)
    ap.add_argument("--results-out", required=True)
    ap.add_argument("--date")
    ap.add_argument("--problems-dir")
    a = ap.parse_args(argv)
    try:
        claim = json.load(open(a.claim, encoding="utf-8"))
        data = json.load(open(a.results_in, encoding="utf-8"))
    except Exception as e:  # noqa: BLE001
        print(f"not recorded: unreadable input ({e.__class__.__name__})")
        return 1
    new, err = entry(a.problem, a.pr, a.author, claim, data, a.date, a.problems_dir)
    if err == "already":
        print(f"already recorded: #{a.pr} for {a.problem}")
        return 3
    if err:
        print(f"not recorded: {err}")
        return 1
    with open(a.results_out, "w", encoding="utf-8") as f:
        json.dump(new, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print(f"recorded: {a.problem} {new['results'][-1]['outcome']} (#{a.pr})")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
