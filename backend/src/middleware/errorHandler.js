/**
 * Centralized error handling for the API.
 *
 * Services/controllers throw `AppError` for expected, actionable failures
 * (validation, not found, forbidden, conflict, etc). Anything else (bugs,
 * unexpected Prisma errors) is logged and mapped to a generic 500 so we
 * never leak internals. Response shape always matches API_CONTRACT.md:
 *   { error: { message, code?, details? } }
 */

class AppError extends Error {
  constructor(status, message, code, details) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function notFoundHandler(req, res, next) {
  next(new AppError(404, `Route not found: ${req.method} ${req.originalUrl}`, 'NOT_FOUND'));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof AppError) {
    return res.status(err.status).json({
      error: {
        message: err.message,
        ...(err.code ? { code: err.code } : {}),
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    });
  }

  // Known Prisma error codes, mapped to sensible HTTP statuses.
  if (err.code === 'P2002') {
    return res.status(409).json({
      error: {
        message: 'A record with this value already exists',
        code: 'CONFLICT',
        details: err.meta,
      },
    });
  }
  if (err.code === 'P2025') {
    return res.status(404).json({
      error: { message: 'Record not found', code: 'NOT_FOUND' },
    });
  }
  if (err.code === 'P2003') {
    return res.status(409).json({
      error: {
        message: 'Related record does not exist',
        code: 'CONFLICT',
        details: err.meta,
      },
    });
  }

  console.error(err);
  const status = typeof err.status === 'number' ? err.status : 500;
  res.status(status).json({
    error: {
      message: status === 500 ? 'Internal server error' : err.message || 'Unexpected error',
      code: err.code && typeof err.code === 'string' && !err.code.startsWith('P')
        ? err.code
        : 'INTERNAL_ERROR',
    },
  });
}

module.exports = { AppError, errorHandler, notFoundHandler };
