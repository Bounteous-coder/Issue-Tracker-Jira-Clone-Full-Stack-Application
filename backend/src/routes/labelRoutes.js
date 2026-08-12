const express = require('express');
const { body, param } = require('express-validator');
const { authenticate, requireProjectRole } = require('../middleware/auth');
const validate = require('../middleware/validate');
const labelController = require('../controllers/labelController');
const { PROJECT_MANAGING_ROLES } = require('../services/projectService');

// Mounted at /api/projects/:projectId/labels
const router = express.Router({ mergeParams: true });

const projectIdParam = param('projectId').isString().notEmpty().withMessage('Invalid project id');
const labelIdParam = param('id').isString().notEmpty().withMessage('Invalid label id');

router.get(
  '/',
  authenticate,
  [projectIdParam],
  validate,
  requireProjectRole(),
  labelController.listLabels
);

router.post(
  '/',
  authenticate,
  [
    projectIdParam,
    body('name').isString().trim().notEmpty().withMessage('name is required'),
    body('color')
      .optional({ nullable: true })
      .isString()
      .matches(/^#[0-9A-Fa-f]{6}$/)
      .withMessage('color must be a hex string, e.g. #A1B2C3'),
  ],
  validate,
  requireProjectRole(),
  labelController.createLabel
);

router.delete(
  '/:id',
  authenticate,
  [projectIdParam, labelIdParam],
  validate,
  requireProjectRole(...PROJECT_MANAGING_ROLES),
  labelController.deleteLabel
);

module.exports = router;
