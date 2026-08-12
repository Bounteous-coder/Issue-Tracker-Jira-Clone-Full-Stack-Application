const express = require('express');
const { body, param, query } = require('express-validator');
const { authenticate, requireProjectRole } = require('../middleware/auth');
const validate = require('../middleware/validate');
const issueController = require('../controllers/issueController');

const router = express.Router();

const STATUS_VALUES = ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE'];
const PRIORITY_VALUES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

const projectIdParam = param('projectId').isString().notEmpty().withMessage('Invalid project id');
const issueIdParam = param('id').isString().notEmpty().withMessage('Invalid issue id');

// --- Nested: /api/projects/:projectId/issues ---

router.get(
  '/projects/:projectId/issues',
  authenticate,
  [
    projectIdParam,
    query('status').optional().isIn(STATUS_VALUES),
    query('priority').optional().isIn(PRIORITY_VALUES),
    query('sortBy').optional().isIn(['createdAt', 'updatedAt']),
    query('sortDir').optional().isIn(['asc', 'desc']),
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1 }),
  ],
  validate,
  requireProjectRole(),
  issueController.listIssues
);

router.post(
  '/projects/:projectId/issues',
  authenticate,
  [
    projectIdParam,
    body('title').isString().trim().notEmpty().withMessage('title is required'),
    body('description').optional({ nullable: true }).isString(),
    body('priority').optional().isIn(PRIORITY_VALUES),
    body('assigneeId').optional({ nullable: true }).isString(),
    body('dueDate').optional({ nullable: true }).isISO8601(),
    body('labelIds').optional().isArray(),
    body('labelIds.*').optional().isString(),
  ],
  validate,
  requireProjectRole(),
  issueController.createIssue
);

// --- Top-level: /api/issues/:id ---

router.get(
  '/issues/:id',
  authenticate,
  [issueIdParam],
  validate,
  issueController.getIssue
);

router.patch(
  '/issues/:id',
  authenticate,
  [
    issueIdParam,
    body('title').optional().isString().trim().notEmpty(),
    body('description').optional({ nullable: true }).isString(),
    body('status').optional().isIn(STATUS_VALUES),
    body('priority').optional().isIn(PRIORITY_VALUES),
    body('assigneeId').optional({ nullable: true }).isString(),
    body('dueDate').optional({ nullable: true }).isISO8601(),
    body('labelIds').optional().isArray(),
    body('labelIds.*').optional().isString(),
  ],
  validate,
  issueController.updateIssue
);

router.delete(
  '/issues/:id',
  authenticate,
  [issueIdParam],
  validate,
  issueController.deleteIssue
);

router.get(
  '/issues/:id/activity',
  authenticate,
  [issueIdParam],
  validate,
  issueController.getIssueActivity
);

module.exports = router;
