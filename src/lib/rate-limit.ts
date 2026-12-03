interface BucketEntry {
  timestamps: number[];
}

const MAX_STORE_SIZE = 10_000;
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;

const globalForRateLimit = globalThis as unknown as {
  rateLimitStore: Map<string, BucketEntry> | undefined;
  rateLimitLastCleanup: number | undefined;
};

const store =
  globalForRateLimit.rateLimitStore ?? new Map<string, BucketEntry>();

if (process.env.NODE_ENV !== "production") {
  globalForRateLimit.rateLimitStore = store;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

function pruneStoreIfNeeded(now: number, maxWindowMs: number): void {
  const lastCleanup = globalForRateLimit.rateLimitLastCleanup ?? 0;
  if (
    store.size < MAX_STORE_SIZE &&
    now - lastCleanup < CLEANUP_INTERVAL_MS
  ) {
    return;
  }

  globalForRateLimit.rateLimitLastCleanup = now;
  const cutoff = now - maxWindowMs;

  for (const [k, entry] of store.entries()) {
    const active = entry.timestamps.filter((ts) => ts > cutoff);
    if (active.length === 0) {
      store.delete(k);
    } else {
      entry.timestamps = active;
    }
  }

  // Garante teto máximo removendo chaves mais antigas se ainda exceder
  while (store.size > MAX_STORE_SIZE) {
    const oldestKey = store.keys().next().value;
    if (!oldestKey) break;
    store.delete(oldestKey);
  }
}

function sanitizeIp(raw: string): string {
  const cleaned = raw.trim().slice(0, 64).replace(/[^a-zA-Z0-9.:_-]/g, "");
  return cleaned || "unknown";
}

/**
 * Extrai IP do cliente respeitando proxy reverso apenas quando TRUST_PROXY="true",
 * prevenindo bypass de rate limiting via spoofing de X-Forwarded-For.
 */
export function getClientIpFromHeaders(headers: Headers): string {
  if (process.env.TRUST_PROXY === "true") {
    const forwarded = headers.get("x-forwarded-for");
    if (forwarded) {
      return sanitizeIp(forwarded.split(",")[0] ?? "");
    }
    const realIp = headers.get("x-real-ip");
    if (realIp) {
      return sanitizeIp(realIp);
    }
  }
  return "direct-client";
}

/**
 * Verifica rate limit sem consumir tentativa (usado em login com falhas registradas separadamente).
 */
export function checkRateLimit(
  key: string,
  maxAttempts = 5,
  windowMs = 15 * 60 * 1000,
): RateLimitResult {
  const now = Date.now();
  pruneStoreIfNeeded(now, windowMs);

  const cutoff = now - windowMs;
  const entry = store.get(key) ?? { timestamps: [] };
  entry.timestamps = entry.timestamps.filter((ts) => ts > cutoff);

  if (entry.timestamps.length >= maxAttempts) {
    const oldest = entry.timestamps[0];
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + windowMs - now) / 1000),
    );
    store.set(key, entry);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  return {
    allowed: true,
    remaining: maxAttempts - entry.timestamps.length,
    retryAfterSeconds: 0,
  };
}

export function recordFailedAttempt(key: string, windowMs = 15 * 60 * 1000): void {
  const now = Date.now();
  pruneStoreIfNeeded(now, windowMs);

  const cutoff = now - windowMs;
  const entry = store.get(key) ?? { timestamps: [] };
  entry.timestamps = entry.timestamps.filter((ts) => ts > cutoff);
  entry.timestamps.push(now);
  store.set(key, entry);
}

/**
 * Verifica e consome uma unidade de cota atomicamente (ideal para endpoints públicos).
 */
export function consumeRateLimit(
  key: string,
  maxRequests = 30,
  windowMs = 60 * 1000,
): RateLimitResult {
  const now = Date.now();
  pruneStoreIfNeeded(now, windowMs);

  const cutoff = now - windowMs;
  const entry = store.get(key) ?? { timestamps: [] };
  entry.timestamps = entry.timestamps.filter((ts) => ts > cutoff);

  if (entry.timestamps.length >= maxRequests) {
    const oldest = entry.timestamps[0];
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + windowMs - now) / 1000),
    );
    store.set(key, entry);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  entry.timestamps.push(now);
  store.set(key, entry);
  return {
    allowed: true,
    remaining: maxRequests - entry.timestamps.length,
    retryAfterSeconds: 0,
  };
}

export function resetRateLimit(key: string): void {
  store.delete(key);
}
