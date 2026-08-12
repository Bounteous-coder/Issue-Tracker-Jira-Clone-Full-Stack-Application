const { verifyToken } = require('../utils/jwt');
const prisma = require('../config/prisma');

function unauthorized(res, message = 'Missing or invalid authentication token') {
  return res.status(401).json({ error: { message, code: 'UNAUTHENTICATED' } });
}

function forbidden(res, message = 'You do not have permission to perform this action') {
  return res.status(403).json({ error: { message, code: 'FORBIDDEN' } });
}

function notFound(res, message = 'Project not found') {
  return res.status(404).json({ error: { message, code: 'NOT_FOUND' } });
}

/**
 * Verifies the `Authorization: Bearer <token>` header and attaches
 * `req.user = { id, role }` (platform role) on success. 401 on failure.
 */
function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return unauthorized(res);
  }

  try {
    const payload = verifyToken(token);
    req.user = { id: payload.sub, role: payload.role };
    return next();
  } catch (err) {
    return unauthorized(res, 'Invalid or expired token');
  }
}

/**
 * Restricts a route to callers whose platform (User.role) is one of `roles`.
 * Must run after `authenticate`.
 */
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return unauthorized(res);
    if (!roles.includes(req.user.role)) return forbidden(res);
    return next();
  };
}

/**
 * Restricts a route to callers who are a member of the target project with a
 * project-scoped role in `roles`. Must run after `authenticate`.
 *
 * Called with no arguments (`requireProjectRole()`), it requires membership
 * only — any project role is accepted, since an empty allow-list would
 * otherwise reject every caller.
 *
 * Resolves the target project id from `req.params.projectId` if present,
 * otherwise falls back to `req.params.id` (routes where the project itself
 * is the resource, e.g. `PATCH /api/projects/:id`).
 *
 * On success attaches `req.projectMember` (the caller's ProjectMember row)
 * for downstream handlers to reuse.
 */
function requireProjectRole(...roles) {
  return async (req, res, next) => {
    if (!req.user) return unauthorized(res);

    const projectId = req.params.projectId || req.params.id;
    if (!projectId) {
      return res.status(400).json({
        error: { message: 'Project id is required', code: 'BAD_REQUEST' },
      });
    }

    try {
      const membership = await prisma.projectMember.findUnique({
        where: { userId_projectId: { userId: req.user.id, projectId } },
      });

      if (membership && (roles.length === 0 || roles.includes(membership.role))) {
        req.projectMember = membership;
        return next();
      }

      // Not authorized — distinguish a genuinely missing project (404) from
      // one that exists but the caller can't access (403).
      const project = await prisma.project.findUnique({
        where: { id: projectId },
        select: { id: true },
      });
      if (!project) return notFound(res);
      return forbidden(res);
    } catch (err) {
      return next(err);
    }
  };
}

module.exports = { authenticate, requireRole, requireProjectRole };
