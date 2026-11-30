const prisma = require('../config/prisma');
const { hashPassword, comparePassword } = require('../utils/hash');
const { signToken } = require('../utils/jwt');
const { generateResetToken, hashResetToken } = require('../utils/resetToken');
const mailer = require('../utils/mailer');

/**
 * Thrown for expected auth failures. authController maps this to the
 * `{ error: { message, code } }` response shape with `statusCode`.
 */
class AuthError extends Error {
  constructor(message, statusCode = 400, code) {
    super(message);
    this.name = 'AuthError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

/**
 * Strip the password hash and any non-contract fields, returning exactly
 * the `{ id, email, name, role }` shape used across the auth responses.
 */
function toPublicUser(user) {
  const { id, email, name, role } = user;
  return { id, email, name, role };
}

async function register({ email, password, name }) {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new AuthError('An account with this email already exists', 409, 'EMAIL_TAKEN');
  }

  const hashed = await hashPassword(password);
  const user = await prisma.user.create({
    data: { email, password: hashed, name },
  });

  const token = signToken({ sub: user.id, role: user.role });
  return { user: toPublicUser(user), token };
}

async function login({ email, password }) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    throw new AuthError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const valid = await comparePassword(password, user.password);
  if (!valid) {
    throw new AuthError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const token = signToken({ sub: user.id, role: user.role });
  return { user: toPublicUser(user), token };
}

async function getById(id) {
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) {
    throw new AuthError('User not found', 404, 'NOT_FOUND');
  }
  return toPublicUser(user);
}

function escapeHtml(value) {
  return String(value).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
}

/**
 * Start the forgot-password flow. Resolves the same way whether or not the
 * email belongs to an account, so callers can't use it to discover users.
 */
async function requestPasswordReset(email) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) return;

  const { token, tokenHash, expiresAt } = generateResetToken();

  // Only the newest link works: requesting another one cancels earlier ones.
  await prisma.$transaction([
    prisma.passwordResetToken.deleteMany({ where: { userId: user.id, usedAt: null } }),
    prisma.passwordResetToken.create({ data: { userId: user.id, tokenHash, expiresAt } }),
  ]);

  const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/$/, '');
  const resetUrl = `${frontendUrl}/reset-password?token=${token}`;

  try {
    await mailer.sendMail({
      to: user.email,
      subject: 'Reset your ProjectFlow password',
      text:
        `Hi ${user.name},\n\n` +
        'Someone asked to reset the password for your ProjectFlow account. ' +
        `Open this link within 1 hour to choose a new password:\n\n${resetUrl}\n\n` +
        "If you didn't ask for this, you can ignore this email; your password won't change.",
      html:
        `<p>Hi ${escapeHtml(user.name)},</p>` +
        '<p>Someone asked to reset the password for your ProjectFlow account. ' +
        'Open this link within 1 hour to choose a new password:</p>' +
        `<p><a href="${resetUrl}">Reset my password</a></p>` +
        "<p>If you didn't ask for this, you can ignore this email; your password won't change.</p>",
    });
  } catch (err) {
    // Surfacing a delivery failure would reveal that the account exists;
    // log it for the operator instead.
    // eslint-disable-next-line no-console
    console.error('Failed to send password reset email:', err);
  }
}

/** Complete the flow: set a new password and burn the token. */
async function resetPassword({ token, password }) {
  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash: hashResetToken(token) },
  });

  if (!record || record.usedAt || record.expiresAt < new Date()) {
    throw new AuthError('This reset link is invalid or has expired', 400, 'INVALID_RESET_TOKEN');
  }

  const hashed = await hashPassword(password);
  const now = new Date();

  await prisma.$transaction([
    prisma.user.update({ where: { id: record.userId }, data: { password: hashed } }),
    // Burn this link and any other outstanding ones for the account.
    prisma.passwordResetToken.updateMany({
      where: { userId: record.userId, usedAt: null },
      data: { usedAt: now },
    }),
  ]);
}

module.exports = {
  register,
  login,
  getById,
  toPublicUser,
  requestPasswordReset,
  resetPassword,
  AuthError,
};
