const { validationResult } = require('express-validator');
const authService = require('../services/authService');

/**
 * If express-validator collected errors on this request, write the 400
 * response and return true so the caller can bail out early.
 */
function sendValidationErrors(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({
      error: {
        message: 'Validation failed',
        code: 'VALIDATION_ERROR',
        details: errors.array().map((e) => ({ field: e.path, message: e.msg })),
      },
    });
    return true;
  }
  return false;
}

/** Map a known AuthError to its HTTP response; otherwise forward to the error middleware. */
function handleError(err, res, next) {
  if (err instanceof authService.AuthError) {
    return res.status(err.statusCode).json({
      error: { message: err.message, code: err.code },
    });
  }
  return next(err);
}

// POST /api/auth/register
async function register(req, res, next) {
  if (sendValidationErrors(req, res)) return;
  try {
    const { email, password, name } = req.body;
    const { user, token } = await authService.register({ email, password, name });
    // user is already stripped of the password hash by authService.toPublicUser
    res.status(201).json({ user, token });
  } catch (err) {
    handleError(err, res, next);
  }
}

// POST /api/auth/login
async function login(req, res, next) {
  if (sendValidationErrors(req, res)) return;
  try {
    const { email, password } = req.body;
    const { user, token } = await authService.login({ email, password });
    res.status(200).json({ user, token });
  } catch (err) {
    handleError(err, res, next);
  }
}

// POST /api/auth/logout
// Stateless JWT — there is no server-side session to invalidate. The client
// is responsible for discarding the token.
async function logout(_req, res) {
  res.status(200).json({ success: true });
}

// GET /api/auth/me
async function me(req, res, next) {
  try {
    const user = await authService.getById(req.user.id);
    res.status(200).json(user);
  } catch (err) {
    handleError(err, res, next);
  }
}

const FORGOT_PASSWORD_MESSAGE =
  'If an account exists for that email, a password reset link has been sent.';

// POST /api/auth/forgot-password
async function forgotPassword(req, res, next) {
  if (sendValidationErrors(req, res)) return;
  try {
    await authService.requestPasswordReset(req.body.email);
    res.status(200).json({ message: FORGOT_PASSWORD_MESSAGE });
  } catch (err) {
    handleError(err, res, next);
  }
}

// POST /api/auth/reset-password
async function resetPassword(req, res, next) {
  if (sendValidationErrors(req, res)) return;
  try {
    const { token, password } = req.body;
    await authService.resetPassword({ token, password });
    res.status(200).json({ message: 'Your password has been reset. You can now log in.' });
  } catch (err) {
    handleError(err, res, next);
  }
}

module.exports = { register, login, logout, me, forgotPassword, resetPassword };
