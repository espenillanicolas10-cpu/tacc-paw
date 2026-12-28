import { ApiHttpError } from './errors';

interface RateLimitBucket {
  timestamps: number[];
}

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
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  return 'unknown';
}

export function enforceRateLimit(
  key: string,
  options: { limit: number; windowMs: number },
): void {
  const buckets = getBuckets();
  const now = Date.now();
  const cutoff = now - options.windowMs;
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
