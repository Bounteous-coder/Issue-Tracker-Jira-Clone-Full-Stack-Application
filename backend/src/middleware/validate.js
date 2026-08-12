const { validationResult } = require('express-validator');
const { AppError } = require('./errorHandler');

/**
 * Runs after express-validator check(...) middlewares. Collects any
 * validation failures into the contract's `details` shape and short-circuits
 * with a 400 AppError; otherwise passes through.
 */
function validate(req, res, next) {
  const result = validationResult(req);
  if (result.isEmpty()) return next();

  const details = result.array({ onlyFirstError: true }).map((e) => ({
    field: e.type === 'field' ? e.path : e.type,
    message: e.msg,
  }));

  next(new AppError(400, 'Validation failed', 'VALIDATION_ERROR', details));
}

module.exports = validate;
