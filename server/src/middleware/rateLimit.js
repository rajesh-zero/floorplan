import rateLimit from 'express-rate-limit';

export function createRateLimiters() {
  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 600,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests, please try again shortly.', code: 'RATE_LIMITED' },
  });

  const authStrictLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 15,
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: 'Too many failed authentication attempts. Please wait 15 minutes and try again.',
      code: 'AUTH_RATE_LIMITED',
    },
  });

  return { apiLimiter, authStrictLimiter };
}
