const rateLimit = require('express-rate-limit');

/**
 * Integration tests (backend/tests/auth.test.js) legitimately exercise
 * register/login far more than a real client would in a 15-minute window,
 * and Jest sets NODE_ENV=test automatically when it isn't already set, so
 * the limiters below are disabled in that environment to keep the suite
 * deterministic without weakening production behavior.
 */
const skipInTest = () => process.env.NODE_ENV === 'test';

const rateLimitedResponse = (message) => ({
  error: { message, code: 'RATE_LIMITED' },
});

/**
 * Stricter limiter for the credential-stuffing/brute-force-prone auth
 * endpoints: `POST /api/auth/login` and `POST /api/auth/register`.
 * 10 requests / 15 minutes per IP.
 */
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipInTest,
  message: rateLimitedResponse('Too many attempts from this IP, please try again later'),
});

/**
 * Lighter, defense-in-depth limiter applied across the whole `/api` surface.
 * 300 requests / 15 minutes per IP — generous enough not to interfere with
 * normal usage, but bounds abuse of any single endpoint.
 */
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipInTest,
  message: rateLimitedResponse('Too many requests from this IP, please try again later'),
});

/**
 * Forgot/reset password: each forgot-password call can send an email, so it
 * gets its own tighter budget. 5 requests / 15 minutes per IP.
 */
const passwordResetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipInTest,
  message: rateLimitedResponse('Too many password reset attempts, please try again later'),
});

module.exports = { authLimiter, apiLimiter, passwordResetLimiter };
