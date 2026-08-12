const jwt = require('jsonwebtoken');

function getSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is not set');
  }
  return secret;
}

/**
 * Sign an access token.
 * @param {{ sub: string, role: string }} payload
 * @returns {string}
 */
function signToken({ sub, role }) {
  return jwt.sign({ sub, role }, getSecret(), {
    expiresIn: process.env.JWT_EXPIRES_IN || '1d',
  });
}

/**
 * Verify and decode an access token.
 * @param {string} token
 * @returns {{ sub: string, role: string, iat: number, exp: number }}
 * @throws if the token is invalid or expired
 */
function verifyToken(token) {
  return jwt.verify(token, getSecret());
}

module.exports = { signToken, verifyToken };
