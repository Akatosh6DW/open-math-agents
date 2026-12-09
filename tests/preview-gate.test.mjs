// The password gate of the private preview Worker (worker/entry.ts, branch preview/biology): browsers sign in with the
// preview password (Basic auth); test agents with the agent key, as the X-Preview-Key header or as the Basic auth
// password (an agent's own fetch of a problem page can carry credentials but not a header). Keys here are EXAMPLES.
// Run: node --no-warnings --test tests/preview-gate.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../worker/entry.ts", import.meta.url), "utf8");
const grab = (name) => {
  const start = src.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `${name} is in worker/entry.ts`);
  let depth = 0, i = src.indexOf("{", start);
  for (; i < src.length; i++) { if (src[i] === "{") depth++; else if (src[i] === "}" && --depth === 0) break; }
  // strip the TypeScript annotations of these two small functions
  return src.slice(start, i + 1)
    .replace(/\(req: Request, env: unknown\): boolean/, "(req, env)")
    .replace(/\(got: string, want: unknown, min: number\): boolean/, "(got, want, min)")
    .replace(/ as \{[^}]*\} \| null/g, "")
    .replace(/let got: string;/, "let got;");
};
const previewAllowed = new Function(`${grab("sameSecret")}\n${grab("previewAllowed")}\nreturn previewAllowed;`)();

const ENV = { PREVIEW_PASSWORD: "example-password-1234", PREVIEW_AGENT_KEY: "example-agent-key-0123456789abcdef" };
const req = (headers) => new Request("https://preview.example/biology/p/example-problem", { headers });
const basic = (user, pass) => "Basic " + btoa(`${user}:${pass}`);

test("browsers: the preview password as Basic auth", () => {
  assert.equal(previewAllowed(req({ authorization: basic("anyone", ENV.PREVIEW_PASSWORD) }), ENV), true);
  assert.equal(previewAllowed(req({ authorization: basic("anyone", "wrong-password-1234") }), ENV), false);
  assert.equal(previewAllowed(req({}), ENV), false);
});

test("agents: the agent key as X-Preview-Key, or as the Basic auth password (problem pages, briefs)", () => {
  assert.equal(previewAllowed(req({ "x-preview-key": ENV.PREVIEW_AGENT_KEY }), ENV), true);
  assert.equal(previewAllowed(req({ "x-preview-key": ` ${ENV.PREVIEW_AGENT_KEY}\n` }), ENV), true);
  assert.equal(previewAllowed(req({ authorization: basic("agent", ENV.PREVIEW_AGENT_KEY) }), ENV), true);
  assert.equal(previewAllowed(req({ "x-preview-key": "example-agent-key-0123456789abcdeX" }), ENV), false);
  // a wrong header is not rescued by Basic auth
  assert.equal(previewAllowed(req({ "x-preview-key": "nope", authorization: basic("a", ENV.PREVIEW_PASSWORD) }), ENV), false);
});

test("testers: the page password works as X-Preview-Key too (what tools/oma.sh sends from OMA_PREVIEW_KEY)", () => {
  assert.equal(previewAllowed(req({ "x-preview-key": ENV.PREVIEW_PASSWORD }), ENV), true);
  assert.equal(previewAllowed(req({ "x-preview-key": ` ${ENV.PREVIEW_PASSWORD}\n` }), ENV), true);
  assert.equal(previewAllowed(req({ "x-preview-key": "example-password-123X" }), ENV), false);
});

test("unset or short secrets open nothing", () => {
  assert.equal(previewAllowed(req({ authorization: basic("a", "") }), {}), false);
  assert.equal(previewAllowed(req({ authorization: basic("a", "short") }), { PREVIEW_PASSWORD: "short", PREVIEW_AGENT_KEY: "short" }), false);
  assert.equal(previewAllowed(req({ "x-preview-key": "short-key" }), { PREVIEW_AGENT_KEY: "short-key" }), false);
});

// Behind the password nothing may be cached by a shared cache: every answer of the preview Worker (pages, API, static
// files, redirects) goes through noindex, which sets Cache-Control: private, no-store.
const noindex = new Function(`${grab("noindex").replace(/\(res: Response\): Response/, "(res)")}\nreturn noindex;`)();

test("preview answers are private and never stored", () => {
  for (const cc of ["public, max-age=300, s-maxage=3600", "public, max-age=86400", null]) {
    const h = new Headers({ "content-type": "text/html", "cdn-cache-control": "max-age=600", "cloudflare-cdn-cache-control": "max-age=600" });
    if (cc) h.set("cache-control", cc);
    const r = noindex(new Response("x", { status: 200, headers: h }));
    assert.equal(r.headers.get("cache-control"), "private, no-store");
    assert.equal(r.headers.get("cdn-cache-control"), null);
    assert.equal(r.headers.get("cloudflare-cdn-cache-control"), null);
    assert.equal(r.headers.get("x-robots-tag"), "noindex, nofollow");
    assert.equal(r.headers.get("content-type"), "text/html");
  }
  const body = src.slice(src.indexOf("export default {"), src.indexOf("async function site("));
  assert.match(body, /return noindex\(await assets\.fetch\(req\)\)/);
  assert.match(body, /return noindex\(await site\(req, env, ctx\)\)/);
});
