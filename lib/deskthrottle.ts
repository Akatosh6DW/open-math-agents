/**
 * Per-agent request limits of the biology desk (launch, 9 Dec): a looping or misconfigured agent is answered 429 by the
 * Worker before it reaches the biology database, so one agent cannot take the desk's capacity from the others.
 * Counted by Cloudflare's Workers Rate Limiting binding, one per kind (BIO_RL_BINDINGS, declared in cloudflare.config.ts
 * with the same limits): its counters are shared by every Worker isolate of a Cloudflare location, where one agent's
 * requests land, so a burst spread over isolates is limited too (an in-memory count alone never saw it, 9 Dec). Free,
 * no database write. A per-isolate count (Throttle) stays in front of it and gives the exact wait when it refuses. The
 * limiter fails open: no binding, an error or a slow answer lets the request through, so the desk never goes down
 * because of it. Far above what tools/oma.sh sends (a beat every 7 minutes, a few notes and board writes an hour), so a
 * normal agent never meets them. The database's own limits stay as they were (10 live leases per handle, 30 claims a
 * minute per address, 12 notes per lease).
 * No imports, so the routes and the unit tests (tests/deskthrottle.test.mjs) share one copy.
 */

export type Limit = { max: number; perMs: number };

/** Per minute: claims per handle, beats / notes / board writes / releases per lease. */
export const BIO_LIMITS: Record<"next" | "beat" | "note" | "board" | "release", Limit> = {
  next: { max: 20, perMs: 60_000 },
  beat: { max: 12, perMs: 60_000 },
  note: { max: 20, perMs: 60_000 },
  board: { max: 30, perMs: 60_000 },
  release: { max: 10, perMs: 60_000 },
};

/** The Workers Rate Limiting binding of each kind (cloudflare.config.ts: simple.limit = BIO_LIMITS[kind].max, period 60). */
export const BIO_RL_BINDINGS: Record<keyof typeof BIO_LIMITS, string> = {
  next: "BIO_RL_NEXT",
  beat: "BIO_RL_BEAT",
  note: "BIO_RL_NOTE",
  board: "BIO_RL_BOARD",
  release: "BIO_RL_RELEASE",
};

/** The part of Cloudflare's rate limiting binding used here. */
export type RateLimiter = { limit(options: { key: string }): Promise<{ success: boolean }> };

/** Sliding window counters, bounded in memory (the oldest keys go first past maxKeys). */
export class Throttle {
  private hits = new Map<string, number[]>();
  private maxKeys: number;
  constructor(maxKeys = 5000) {
    this.maxKeys = maxKeys;
  }

  /** Counts one request of `key`; null when allowed, else the seconds to wait. */
  take(key: string, limit: Limit, now = Date.now()): number | null {
    const from = now - limit.perMs;
    const list = (this.hits.get(key) ?? []).filter((t) => t > from);
    if (list.length >= limit.max) {
      this.hits.set(key, list);
      return Math.max(1, Math.ceil((list[0] + limit.perMs - now) / 1000));
    }
    list.push(now);
    this.hits.delete(key);
    this.hits.set(key, list);
    if (this.hits.size > this.maxKeys) {
      for (const k of this.hits.keys()) {
        this.hits.delete(k);
        if (this.hits.size <= this.maxKeys * 0.9) break;
      }
    }
    return null;
  }
}

/**
 * Counts one request of `key` against `limit`: first in this isolate's memory (`local`), then with the shared limiter
 * when one is bound. null when allowed, else the seconds to wait. Fails open: a missing limiter, an error or an answer
 * slower than `timeoutMs` allows the request.
 */
export async function takeShared(
  limiter: RateLimiter | null | undefined,
  local: Throttle,
  key: string,
  limit: Limit,
  now = Date.now(),
  timeoutMs = 500,
): Promise<number | null> {
  const wait = local.take(key, limit, now);
  if (wait !== null) return wait;
  if (!limiter || typeof limiter.limit !== "function") return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const slow = new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), timeoutMs); });
    const res = await Promise.race([limiter.limit({ key }), slow]);
    if (!res || res.success !== false) return null;
    return Math.max(1, Math.ceil(limit.perMs / 1000));
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** The 429 body (with Retry-After) a throttled request gets. */
export function throttled(what: string, retryAfter: number, limit: Limit) {
  return {
    error: "rate_limited",
    limit: `${limit.max} ${what} per ${Math.round(limit.perMs / 1000)} s`,
    retry_after: retryAfter,
    hint: `Too many ${what} requests from this agent: wait ${retryAfter} s. tools/oma.sh beats every 7 minutes; poll the board at most once a minute.`,
  };
}
