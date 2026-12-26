import { getAiConfig } from "../ai/config/ai.config.js";

const buckets = new Map();

const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;
let lastCleanup = Date.now();

const pruneExpiredBuckets = (now, windowMs) => {
  if (now - lastCleanup < CLEANUP_INTERVAL_MS) return;
  lastCleanup = now;
  for (const [key, entry] of buckets.entries()) {
    if (now - entry.windowStart > windowMs * 2) {
      buckets.delete(key);
    }
  }
};

export const aiRateLimiter = (req, res, next) => {
  const { rateLimitPerMinute } = getAiConfig();
  const windowMs = 60 * 1000;
  const now = Date.now();
  pruneExpiredBuckets(now, windowMs);

  const userKey = req.user?._id
    ? `user:${req.user._id}`
    : req.headers["x-ai-session"]
      ? `guest:${String(req.headers["x-ai-session"]).slice(0, 64)}`
      : `ip:${req.ip || req.socket?.remoteAddress || "unknown"}`;

  let entry = buckets.get(userKey);
  if (!entry || now - entry.windowStart >= windowMs) {
    entry = { count: 0, windowStart: now };
  }

  entry.count += 1;
  buckets.set(userKey, entry);

  const remaining = Math.max(0, rateLimitPerMinute - entry.count);
  const resetSec = Math.ceil((entry.windowStart + windowMs - now) / 1000);

  res.setHeader("X-RateLimit-Limit", String(rateLimitPerMinute));
  res.setHeader("X-RateLimit-Remaining", String(remaining));
  res.setHeader("X-RateLimit-Reset", String(Math.max(1, resetSec)));

  if (entry.count > rateLimitPerMinute) {
    return res.status(429).json({
      success: false,
      message: `Too many AI requests. Please wait ${Math.max(1, resetSec)} seconds before trying again.`,
    });
  }

  next();
};

export const resetAiRateLimiterForTests = () => {
  buckets.clear();
};
