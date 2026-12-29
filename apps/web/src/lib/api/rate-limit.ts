import { ApiHttpError } from './errors';

interface RateLimitBucket {
  timestamps: number[];
}

const MAX_RATE_LIMIT_BUCKETS = 2000;
const PRUNE_THRESHOLD_BUCKETS = 1000;

const globalForRateLimit = globalThis as typeof globalThis & {
  __pawRateLimitBuckets?: Map<string, RateLimitBucket>;
};

function getBuckets(): Map<string, RateLimitBucket> {
  if (!globalForRateLimit.__pawRateLimitBuckets) {
    globalForRateLimit.__pawRateLimitBuckets = new Map();
  }
  return globalForRateLimit.__pawRateLimitBuckets;
}

export function getClientIpKey(request: Request): string {
  const vercelIp = request.headers.get('x-vercel-forwarded-for')?.trim();
  if (vercelIp) {
    const first = vercelIp.split(',')[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const cfIp = request.headers.get('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp.slice(0, 64);
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp.slice(0, 64);
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const hops = forwarded
      .split(',')
      .map((part) => part.trim())
      .filter((part) => part.length > 0);
    const proxyHop = hops[hops.length - 1];
    if (proxyHop) return proxyHop.slice(0, 64);
  }
  return 'unknown';
}

export function enforceRateLimit(
  key: string,
  options: { limit: number; windowMs: number },
): void {
  const buckets = getBuckets();
  const now = Date.now();
  const cutoff = now - options.windowMs;

  if (buckets.size >= PRUNE_THRESHOLD_BUCKETS) {
    for (const [bucketKey, entry] of buckets.entries()) {
      const kept = entry.timestamps.filter((ts) => ts > cutoff);
      if (kept.length === 0) {
        buckets.delete(bucketKey);
      } else {
        entry.timestamps = kept;
      }
    }
  }

  if (!buckets.has(key) && buckets.size >= MAX_RATE_LIMIT_BUCKETS) {
    const oldestKey = buckets.keys().next().value;
    if (oldestKey !== undefined) {
      buckets.delete(oldestKey);
    }
  }

  const bucket = buckets.get(key) ?? { timestamps: [] };
  const recent = bucket.timestamps.filter((ts) => ts > cutoff);

  if (recent.length >= options.limit) {
    bucket.timestamps = recent;
    buckets.set(key, bucket);
    throw new ApiHttpError(
      429,
      'RATE_LIMITED',
      'Too many requests. Please wait a moment and try again.',
    );
  }

  recent.push(now);
  bucket.timestamps = recent;
  buckets.set(key, bucket);
}

export function resetRateLimits(): void {
  getBuckets().clear();
}
