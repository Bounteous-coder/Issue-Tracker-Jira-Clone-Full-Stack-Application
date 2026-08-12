const prisma = require('../config/prisma');
const { hashPassword, comparePassword } = require('../utils/hash');
const { signToken } = require('../utils/jwt');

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

module.exports = { register, login, getById, toPublicUser, AuthError };
