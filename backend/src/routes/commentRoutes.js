const express = require('express');
const { body, param, query } = require('express-validator');
const { authenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');
const commentController = require('../controllers/commentController');

// Mounted with mergeParams at /api/issues/:issueId/comments
const router = express.Router({ mergeParams: true });

const issueIdParam = param('issueId').isString().notEmpty().withMessage('Invalid issue id');

router.get(
  '/',
  authenticate,
  [
    issueIdParam,
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1 }),
  ],
  validate,
  commentController.listComments
);

router.post(
  '/',
  authenticate,
  [issueIdParam, body('content').isString().trim().notEmpty().withMessage('content is required')],
  validate,
  commentController.createComment
);

module.exports = router;
