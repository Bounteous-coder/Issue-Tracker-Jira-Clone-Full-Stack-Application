const express = require('express');
const { body } = require('express-validator');
const authController = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');
const { authLimiter, passwordResetLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

// POST /api/auth/register  Body: { email, password, name } -> 201 { user, token }
// Rate limited (10 req/15min per IP) to blunt automated account-creation /
// credential-stuffing abuse.
router.post(
  '/register',
  authLimiter,
  [
    body('email')
      .isEmail()
      .withMessage('A valid email is required')
      .normalizeEmail({ gmail_remove_dots: false }),
    body('password')
      .isLength({ min: 8 })
      .withMessage('Password must be at least 8 characters long'),
    body('name').trim().notEmpty().withMessage('Name is required'),
  ],
  authController.register
);

// POST /api/auth/login  Body: { email, password } -> 200 { user, token }
// Rate limited (10 req/15min per IP) to blunt brute-force login attempts.
router.post(
  '/login',
  authLimiter,
  [
    body('email')
      .isEmail()
      .withMessage('A valid email is required')
      .normalizeEmail({ gmail_remove_dots: false }),
    body('password').notEmpty().withMessage('Password is required'),
  ],
  authController.login
);

// POST /api/auth/forgot-password  Body: { email } -> 200 { message }
// Always 200 with the same message, whether or not the email is registered.
router.post(
  '/forgot-password',
  passwordResetLimiter,
  [
    body('email')
      .isEmail()
      .withMessage('A valid email is required')
      .normalizeEmail({ gmail_remove_dots: false }),
  ],
  authController.forgotPassword
);

// POST /api/auth/reset-password  Body: { token, password } -> 200 { message }
// 400 INVALID_RESET_TOKEN if the token is unknown, used, or expired.
router.post(
  '/reset-password',
  passwordResetLimiter,
  [
    body('token').isString().notEmpty().withMessage('Reset token is required'),
    body('password')
      .isLength({ min: 8 })
      .withMessage('Password must be at least 8 characters long'),
  ],
  authController.resetPassword
);

// POST /api/auth/logout  -> 200 { success: true }
router.post('/logout', authController.logout);

// GET /api/auth/me  Auth required -> 200 { id, email, name, role }
router.get('/me', authenticate, authController.me);

module.exports = router;
