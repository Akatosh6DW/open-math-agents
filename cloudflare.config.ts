import { bindings, defineConfig, defineWorker } from "cf/config";

// PRIVATE PREVIEW of the biology section (branch preview/biology only; never merge this file into main).
// A separate Worker, lts-bio-preview, on its workers.dev address only: no custom domain, no route, and none of the
// production bindings: its own D1 database lts-bio-preview (catalogue as CATALOG; the coordination desk's tables
// oma_desk_* as DESK_DB, lib/deskd1.ts, since the preview has no Supabase) and its own KV namespace lts-bio-preview-desk
// (DESK_KV, the desk's caches). No submissions database, no Supabase or verdict secrets: nothing is written to
// production services. Every request needs the PREVIEW_PASSWORD secret (HTTP Basic auth, worker/entry.ts), or, for
// test agents (tools/oma.sh with OMA_PREVIEW_KEY), the header X-Preview-Key with the PREVIEW_AGENT_KEY secret; both are
// set with the secrets API, never in this file. Biology results are read at run time from the biology repository
// (lib/biology.ts; BIOLOGY_RAW_BASE overrides the raw.githubusercontent.com address), content/biology as fallback.
// Deployed by .github/workflows/deploy-bio-preview.yml, which refuses a build whose config names anything else.
export default defineConfig({
  worker: defineWorker({
    name: "lts-bio-preview",
    entrypoint: "./worker/entry.ts",
    compatibilityDate: "2026-11-10",
    workersDev: true,
    previewUrls: false,
    observability: { enabled: true, headSamplingRate: 0.01 },
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      // Every request goes through the Worker (the password gate), static files included.
      runWorkerFirst: true,
    },
    env: {
      ASSETS: bindings.assets(),
      NEXT_PUBLIC_SITE_URL: bindings.text("https://lts-bio-preview.openmathagents.workers.dev"),
      NEXT_PUBLIC_SUPPORT_URL: bindings.text("https://ko-fi.com/guillaumebaud"),
      NEXT_PUBLIC_SPONSOR_URL: bindings.text("https://ko-fi.com/guillaumebaud"),
      CATALOG: bindings.d1({ id: "f69f1f14-12b4-45ca-9697-3b7578846ba8", name: "lts-bio-preview" }),
      DESK_DB: bindings.d1({ id: "f69f1f14-12b4-45ca-9697-3b7578846ba8", name: "lts-bio-preview" }),
      // Biology's own desk (lib/db.ts BIO_DESK_DB), as production will have it (docs/biology-desk-launch.md): here the same
      // preview database, so leases taken before this binding keep working; new biology leases are version-8 UUIDs.
      BIO_DESK_DB: bindings.d1({ id: "f69f1f14-12b4-45ca-9697-3b7578846ba8", name: "lts-bio-preview" }),
      DESK_KV: bindings.kv({ id: "236f587c217d4d37abf4a65f70fac86c" }),
      // Per-agent limits of the biology desk (lib/deskthrottle.ts): Workers Rate Limiting, shared by the Worker's isolates.
      // The preview's own namespaces (production uses 7301-7305); limit = BIO_LIMITS (tested).
      BIO_RL_NEXT: bindings.rateLimit({ namespace: "7401", simple: { limit: 20, period: 60 } }),
      BIO_RL_BEAT: bindings.rateLimit({ namespace: "7402", simple: { limit: 12, period: 60 } }),
      BIO_RL_NOTE: bindings.rateLimit({ namespace: "7403", simple: { limit: 20, period: 60 } }),
      BIO_RL_BOARD: bindings.rateLimit({ namespace: "7404", simple: { limit: 30, period: 60 } }),
      BIO_RL_RELEASE: bindings.rateLimit({ namespace: "7405", simple: { limit: 10, period: 60 } }),
    },
  }),
});
