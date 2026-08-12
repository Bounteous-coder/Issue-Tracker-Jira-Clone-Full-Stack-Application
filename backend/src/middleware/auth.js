// PLACEHOLDER — will be overwritten by the db-auth lane at merge time
//
// Minimal stand-in for the real db-auth lane's authentication/authorization
// middleware, built only so the backend-API lane's routes are wireable and
// testable before that lane lands. Exports the same names/shapes documented
// in API_CONTRACT.md (`authenticate`, `requireRole`, `requireProjectRole`)
// so downstream code should not need to change at merge time.
const jwt = require('jsonwebtoken');
const prisma = require('../config/prisma');
const { AppError } = require('./errorHandler');

/**
 * Populates req.user = { id, role } from a Bearer JWT (payload: { sub, role }
 * per API_CONTRACT.md). Falls back to trusting `x-user-id` / `x-user-role`
 * test headers when no token is present, purely so this lane's endpoints can
 * be exercised without a real login flow. The real auth lane should replace
 * this file wholesale.
 */
async function authenticate(req, res, next) {
  try {
    const header = req.headers.authorization;

    if (header && header.startsWith('Bearer ')) {
      const token = header.slice(7).trim();
      try {
        const payload = jwt.verify(token, process.env.JWT_SECRET || 'change-me-in-production');
        req.user = { id: payload.sub, role: payload.role };
        return next();
      } catch (err) {
        return next(new AppError(401, 'Invalid or expired token', 'UNAUTHENTICATED'));
      }
    }

    if (req.headers['x-user-id']) {
      req.user = {
        id: req.headers['x-user-id'],
        role: req.headers['x-user-role'] || 'DEVELOPER',
      };
      return next();
    }

    return next(new AppError(401, 'Authentication required', 'UNAUTHENTICATED'));
  } catch (err) {
    next(err);
  }
}

/** Checks the authenticated user's platform-level (User.role) role. */
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return next(new AppError(401, 'Authentication required', 'UNAUTHENTICATED'));
    if (!roles.includes(req.user.role)) {
      return next(new AppError(403, 'Insufficient permissions', 'FORBIDDEN'));
    }
    next();
  };
}

/**
 * Checks project-scoped membership/role (ProjectMember.role). Resolves the
 * project id from `req.params.projectId` or `req.params.id`. Call with no
 * arguments to require membership only (any role); pass roles to further
 * restrict. Attaches the membership row as `req.projectMember`.
 */
function requireProjectRole(...roles) {
  return async (req, res, next) => {
    try {
      if (!req.user) return next(new AppError(401, 'Authentication required', 'UNAUTHENTICATED'));

      const projectId = req.params.projectId || req.params.id;
      if (!projectId) {
        return next(new AppError(400, 'Project id missing from route', 'BAD_REQUEST'));
      }

      const membership = await prisma.projectMember.findUnique({
        where: { userId_projectId: { userId: req.user.id, projectId } },
      });

      if (!membership) {
        return next(new AppError(403, 'Not a member of this project', 'FORBIDDEN'));
      }

      req.projectMember = membership;

      if (roles.length && !roles.includes(membership.role)) {
        return next(new AppError(403, 'Insufficient project permissions', 'FORBIDDEN'));
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}

module.exports = { authenticate, requireRole, requireProjectRole };
