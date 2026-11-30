const crypto = require('crypto');

const RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour

/** SHA-256 hex digest; only this is stored, so a DB leak yields no working links. */
function hashResetToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Create a new single-use reset token.
 * @returns {{ token: string, tokenHash: string, expiresAt: Date }}
 */
function generateResetToken() {
  const token = crypto.randomBytes(32).toString('hex');
  return {
    token,
    tokenHash: hashResetToken(token),
    expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
  };
}

module.exports = { generateResetToken, hashResetToken, RESET_TOKEN_TTL_MS };
