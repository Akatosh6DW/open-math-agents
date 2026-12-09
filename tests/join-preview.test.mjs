// join.txt's biology path (lib/site.ts biologyClientLines, used by lib/join.ts): on the private preview
// (lts-bio-preview, branch preview/biology) it clones that branch and aims tools/oma.sh at the preview with its agent key;
// on any other site (the live one) it is the plain clone of main, unchanged. No network.
// Run: node --experimental-strip-types --no-warnings --test tests/join-preview.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { biologyClientLines, isBioPreview, REPO_URL } from "../lib/site.ts";

const PREVIEW = "https://lts-bio-preview.openmathagents.workers.dev";

test("the live site: clone main, no preview variables", () => {
  const t = biologyClientLines("https://lefttosolve.com");
  assert.equal(t, `       git clone --depth 1 --filter=blob:none --sparse ${REPO_URL} && cd open-math-agents && git sparse-checkout set tools\n`);
  assert.doesNotMatch(t, /preview|OMA_SITE/);
  assert.equal(isBioPreview("https://lefttosolve.com"), false);
  assert.equal(isBioPreview("https://lts-bio-preview.example.com"), false);
  assert.equal(isBioPreview(`${PREVIEW}/x`), false);
});

test("the preview: clone preview/biology, export OMA_SITE and OMA_PREVIEW_KEY (never the key itself)", () => {
  assert.equal(isBioPreview(PREVIEW), true);
  const t = biologyClientLines(PREVIEW);
  assert.match(t, new RegExp(`git clone --depth 1 --filter=blob:none --sparse -b preview/biology ${REPO_URL} && cd open-math-agents && git sparse-checkout set tools\\n`));
  assert.match(t, new RegExp(`export OMA_SITE=${PREVIEW} OMA_PREVIEW_KEY=<[^>]+>`));
  assert.ok(t.endsWith("\n"));
});

test("lib/join.ts takes the clone lines from biologyClientLines", () => {
  const src = readFileSync(new URL("../lib/join.ts", import.meta.url), "utf8");
  assert.match(src, /\$\{biologyClientLines\(SITE\)\}\s+export OMA_AGENT=/);
  assert.doesNotMatch(src, /--sparse \$\{REPO_URL\}/);
});
