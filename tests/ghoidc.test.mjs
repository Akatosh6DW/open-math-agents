// lib/ghoidc.ts: GitHub's keys fetched once per isolate and shared (concurrent requests in a fresh isolate all verify,
// not refused for 60 s), a failed fetch not remembered, a forged kid not fetched for again within 10 s.
// node --experimental-strip-types --no-warnings --test tests/ghoidc.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

const STUBS = { "server-only": "export {};", "@/lib/site": `export const REPO = "o/r";` };
registerHooks({
  resolve(specifier, context, next) {
    if (specifier in STUBS) return { url: `stub:${specifier}`, shortCircuit: true, format: "module" };
    if (!specifier.startsWith("@/")) return next(specifier, context);
    return next(new URL(`../${specifier.slice(2)}.ts`, import.meta.url).href, context);
  },
  load(url, context, next) {
    if (url.startsWith("stub:")) return { format: "module", source: STUBS[url.slice(5)], shortCircuit: true };
    return next(url, context);
  },
});

const b64u = (b) => Buffer.from(b).toString("base64url");
const pair = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
const jwk = { ...(await crypto.subtle.exportKey("jwk", pair.publicKey)), kid: "k1" };
async function token(kid = "k1", claims = {}) {
  const h = b64u(JSON.stringify({ alg: "RS256", kid }));
  const now = Math.floor(Date.now() / 1000);
  const c = b64u(JSON.stringify({ iss: "https://token.actions.githubusercontent.com", aud: "lefttosolve.com", exp: now + 300, repository_id: 1471973920,
    ref: "refs/heads/main", repository: "o/r", workflow_ref: "o/r/.github/workflows/batch-pr.yml@refs/heads/main", ...claims }));
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", pair.privateKey, new TextEncoder().encode(`${h}.${c}`));
  return `${h}.${c}.${b64u(new Uint8Array(sig))}`;
}
let calls = 0, fail = 0;
globalThis.fetch = async () => {
  calls++;
  await new Promise((r) => setTimeout(r, 50));   // (slow enough that the other requests arrive meanwhile)
  if (fail > 0) { fail--; return new Response("no", { status: 500 }); }
  return new Response(JSON.stringify({ keys: [jwk] }), { status: 200 });
};
let n = 0;
const fresh = async () => import(`../lib/ghoidc.ts?i=${n++}`);   // a fresh isolate: the module's state anew

test("concurrent requests in a fresh isolate all verify, with one fetch", async () => {
  const { verifyWorkflowToken } = await fresh(); calls = 0;
  const t = await token();
  const r = await Promise.all(Array.from({ length: 8 }, () => verifyWorkflowToken(t)));
  assert.ok(r.every((c) => c && c.repository === "o/r"), "every valid token verified");
  assert.equal(calls, 1);
});

test("a failed fetch is not remembered: the next request fetches again", async () => {
  const { verifyWorkflowToken } = await fresh(); calls = 0; fail = 1;
  const t = await token();
  assert.equal(await verifyWorkflowToken(t), null, "the fetch failed: refused");
  assert.ok(await verifyWorkflowToken(t), "the next request fetches again and verifies");
  assert.equal(calls, 2);
});

test("a forged kid is not fetched for again within 10 s; the wrong workflow is refused", async () => {
  const { verifyWorkflowToken } = await fresh(); calls = 0;
  assert.ok(await verifyWorkflowToken(await token()));
  assert.equal(await verifyWorkflowToken(await token("forged")), null);
  assert.equal(await verifyWorkflowToken(await token("forged2")), null);
  assert.equal(calls, 1, "no fetch for a forged kid right after one that succeeded");
  assert.equal(await verifyWorkflowToken(await token("k1", { workflow_ref: "o/r/.github/workflows/check-proof.yml@refs/heads/main" })), null);
});
