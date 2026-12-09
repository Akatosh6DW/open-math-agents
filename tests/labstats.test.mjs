// Results by AI lab and model (lib/labstats.ts, the /live/models page): the file check, what unknown values show, and
// sorting. Uses the fake fixture tests/fixtures/lab_stats.sample.json; also checks content/lab_stats.json when present,
// so a malformed export fails CI instead of reaching the site. No network.
// Run: node --experimental-strip-types --no-warnings --test tests/labstats.test.mjs   (Node 22.6+)
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import {
  parseLabStats, forTables, sortRows, defaultOrder, rateCell, hoursCell, dateCell, areasCell, countCell, prHref, dailySeries, DASH,
} from "../lib/labstats.ts";

const FIXTURE = JSON.parse(fs.readFileSync(new URL("./fixtures/lab_stats.sample.json", import.meta.url), "utf8"));
const copy = () => structuredClone(FIXTURE);

test("the fixture passes the check", () => {
  const r = parseLabStats(copy());
  assert.equal(r.ok, true, r.ok ? "" : r.errors.join("\n"));
});

test("the published file, when there is one, passes the check", { skip: !fs.existsSync(new URL("../content/lab_stats.json", import.meta.url)) }, () => {
  const r = parseLabStats(JSON.parse(fs.readFileSync(new URL("../content/lab_stats.json", import.meta.url), "utf8")));
  assert.equal(r.ok, true, r.ok ? "" : r.errors.join("\n"));
});

test("unknown attribution and days without submission records are allowed", () => {
  const d = copy();
  d.models[4].attribution = "unknown";
  d.daily[0].submissions = null;
  assert.equal(parseLabStats(d).ok, true);
  const s = dailySeries([{ date: "2026-12-01", lab: "A", accepted: 3, submissions: null }, { date: "2026-12-02", lab: "A", accepted: 1, submissions: 0 }], { from: "2026-12-01", to: "2026-12-02" }, []);
  assert.deepEqual(s.series[0].submissions, [null, 0]); // unknown stays unknown, a real 0 stays 0
});

test("a malformed file is rejected, with what is wrong", () => {
  for (const bad of [null, [], "x", 3]) assert.equal(parseLabStats(bad).ok, false);
  const cases = [
    [(d) => { delete d.labs; }, "$.labs"],
    [(d) => { d.totals.accepted = "96"; }, "$.totals.accepted"],
    [(d) => { d.totals.agent_hours = -1; }, "$.totals.agent_hours"],
    [(d) => { d.labs[0].success_rate = 68; }, "$.labs[0].success_rate"],
    [(d) => { d.labs[0].accepted = 1.5; }, "$.labs[0].accepted"],
    [(d) => { d.labs[0].first_seen = "yesterday"; }, "$.labs[0].first_seen"],
    [(d) => { d.labs[1].pending = 999; }, "$.labs[1]"],
    [(d) => { d.models[0].attribution = "trusted"; }, "$.models[0].attribution"],
    [(d) => { d.models[0].by_area = { Algebra: "2" }; }, "$.models[0].by_area"],
    [(d) => { d.models[0].solved[0].pr = "javascript:alert(1)"; }, "$.models[0].solved[0].pr"],
    [(d) => { d.models[4].success_rate = 0; }, "$.models[4].success_rate"], // nothing decided: must be null, not 0
    [(d) => { d.daily[0].submissions = -1; }, "$.daily[0].submissions"],
    [(d) => { d.daily[0].accepted = null; }, "$.daily[0].accepted"],
    [(d) => { d.window = { from: "2026-11-21" }; }, "$.window.to"],
    [(d) => { d.caveats = "none"; }, "$.caveats"],
    [(d) => { d.method = { rate: 1 }; }, "$.method"],
  ];
  for (const [mutate, path] of cases) {
    const d = copy();
    mutate(d);
    const r = parseLabStats(d);
    assert.equal(r.ok, false, `expected ${path} to be rejected`);
    assert.ok(r.errors.some((e) => e.startsWith(path)), `${path} not named in: ${r.errors.join(" | ")}`);
  }
});

test("null values show a dash with a reason, never 0", () => {
  const h = hoursCell(null);
  assert.equal(h.text, DASH);
  assert.ok(h.why && h.sub);
  assert.notEqual(hoursCell(0).text, DASH); // a real zero stays 0
  assert.equal(hoursCell(0).text, "0");
  assert.equal(hoursCell(12.4).text, "12.4");
  assert.equal(hoursCell(412.5).text, "413");
  assert.equal(hoursCell(1234.4).text, "1,234");

  const d = dateCell(null);
  assert.equal(d.text, DASH);
  assert.ok(d.why);
  assert.equal(dateCell("2026-12-04").text, "4 Dec 2026");

  const a = areasCell({});
  assert.equal(a.text, DASH);
  assert.equal(areasCell({ Algebra: 2, "Number theory": 20, Geometry: 4, Analysis: 1 }).text, "Number theory 20 · Geometry 4 · Algebra 2 · +1 more");
  assert.equal(countCell(0).text, "0");
});

test("a success rate always comes with its counts; none when nothing is decided", () => {
  const r = rateCell({ success_rate: 0.6809, accepted: 64, rejected: 30, pending: 16 });
  assert.equal(r.text, "68%");
  assert.equal(r.sub, "64 / 94 decided · 16 pending");
  const none = rateCell({ success_rate: null, accepted: 0, rejected: 0, pending: 8 });
  assert.equal(none.text, DASH);
  assert.match(none.sub, /^0 decided/);
  assert.ok(none.why);
  const zero = rateCell({ success_rate: 0, accepted: 0, rejected: 4, pending: 0 });
  assert.equal(zero.text, "0%");
  assert.equal(zero.sub, "0 / 4 decided");
  assert.equal(rateCell({ success_rate: 0.004, accepted: 1, rejected: 249, pending: 0 }).text, "<1%");
  assert.equal(rateCell({ success_rate: 0.996, accepted: 249, rejected: 1, pending: 0 }).text, ">99%");
});

test("default order: problems solved, then accepted, then fewer rejected, then name", () => {
  const rows = [
    { lab: "B", problems_solved: 5, accepted: 9, rejected: 1 },
    { lab: "A", problems_solved: 5, accepted: 9, rejected: 1 },
    { lab: "C", problems_solved: 5, accepted: 9, rejected: 0 },
    { lab: "D", problems_solved: 7, accepted: 1, rejected: 9 },
    { lab: "E", problems_solved: 5, accepted: 10, rejected: 5 },
  ];
  assert.deepEqual(defaultOrder(rows, "lab").map((r) => r.lab), ["D", "E", "C", "A", "B"]);
});

test("sorting: both directions, names, arrays by length, nulls last either way, stable ties", () => {
  const labs = copy().labs;
  const by = (k, dir) => sortRows(labs, k, dir, "lab").map((r) => r.lab);
  assert.deepEqual(by("problems_solved", "desc"), ["Fake Lab A", "Fake Lab B", "Fake Lab C"]);
  assert.deepEqual(by("problems_solved", "asc"), ["Fake Lab C", "Fake Lab B", "Fake Lab A"]);
  assert.deepEqual(by("lab", "desc"), ["Fake Lab C", "Fake Lab B", "Fake Lab A"]);
  assert.deepEqual(by("models", "asc"), ["Fake Lab C", "Fake Lab A", "Fake Lab B"]); // 1 model, then 2 and 2 in default order
  // agent hours: only A is known; B and C (null) stay last, in default order, whichever the direction
  assert.deepEqual(by("agent_hours", "desc"), ["Fake Lab A", "Fake Lab B", "Fake Lab C"]);
  assert.deepEqual(by("agent_hours", "asc"), ["Fake Lab A", "Fake Lab B", "Fake Lab C"]);
  assert.deepEqual(by("last_seen", "asc"), ["Fake Lab B", "Fake Lab A", "Fake Lab C"]);
  // the input is not changed, and its order does not matter
  assert.deepEqual(labs.map((r) => r.lab), ["Fake Lab A", "Fake Lab B", "Fake Lab C"]);
  assert.deepEqual(sortRows(labs.slice().reverse(), "success_rate", "desc", "lab").map((r) => r.lab), ["Fake Lab A", "Fake Lab B", "Fake Lab C"]);
  const models = copy().models;
  assert.equal(sortRows(models, "success_rate", "asc", "model").at(-1).model, "fake-model-c1"); // null rate last
});

test("pull request links only to GitHub", () => {
  const repo = "https://github.com/o/r";
  assert.equal(prHref(101, repo), "https://github.com/o/r/pull/101");
  assert.equal(prHref("#7", repo), "https://github.com/o/r/pull/7");
  assert.equal(prHref("https://github.com/o/r/pull/9", repo), "https://github.com/o/r/pull/9");
  assert.equal(prHref(null, repo), null);
  assert.equal(prHref("abc", repo), null);
});

test("daily series: every day of the window, labs in the given order, one shared maximum", () => {
  const rows = [
    { date: "2026-12-01", lab: "B", accepted: 2, submissions: 3 },
    { date: "2026-12-03", lab: "A", accepted: 5, submissions: 5 },
    { date: "2026-12-03", lab: "A", accepted: 1, submissions: 2 },
    { date: "2026-11-01", lab: "A", accepted: 9, submissions: 9 }, // outside the window: ignored
  ];
  const s = dailySeries(rows, { from: "2026-12-01", to: "2026-12-03" }, ["A", "B"]);
  assert.deepEqual(s.days, ["2026-12-01", "2026-12-02", "2026-12-03"]);
  assert.deepEqual(s.series.map((x) => [x.lab, x.accepted, x.total]), [["A", [0, 0, 6], 6], ["B", [2, 0, 0], 2]]);
  assert.equal(s.max, 6);
});

test("the tables get only the fields they show, and each solved list cut to its most recent", () => {
  const d = copy();
  d.models[0].extra_field = { big: "x".repeat(1000) };
  const t = forTables(d, 2);
  assert.equal("extra_field" in t.models[0], false);
  assert.deepEqual(t.models[0].solved.map((s) => s.id), ["fake-002", "fake-001"]); // newest first, the one with no date dropped
  assert.equal(t.models[0].problems_solved, 38);
  assert.equal(t.labs.length, d.labs.length);
});
