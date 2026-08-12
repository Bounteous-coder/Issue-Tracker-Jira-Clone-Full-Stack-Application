const express = require('express');
const { body, param } = require('express-validator');
const { authenticate, requireProjectRole } = require('../middleware/auth');
const validate = require('../middleware/validate');
const projectController = require('../controllers/projectController');
const { PROJECT_MANAGING_ROLES } = require('../services/projectService');

const router = express.Router();

const idParam = param('id').isString().notEmpty().withMessage('Invalid project id');
const memberUserIdParam = param('userId').isString().notEmpty().withMessage('Invalid user id');

router.get('/', authenticate, projectController.listProjects);

router.post(
  '/',
  authenticate,
  [
    body('name').isString().trim().notEmpty().withMessage('name is required'),
    body('description').optional({ nullable: true }).isString(),
  ],
  validate,
  projectController.createProject
);

router.get(
  '/:id',
  authenticate,
  [idParam],
  validate,
  requireProjectRole(),
  projectController.getProject
);

router.patch(
  '/:id',
  authenticate,
  [
    idParam,
    body('name').optional().isString().trim().notEmpty(),
    body('description').optional({ nullable: true }).isString(),
  ],
  validate,
  requireProjectRole(...PROJECT_MANAGING_ROLES),
  projectController.updateProject
);

router.delete(
  '/:id',
  authenticate,
  [idParam],
  validate,
  requireProjectRole('ADMIN'),
  projectController.deleteProject
);

router.post(
  '/:id/members',
  authenticate,
  [
    idParam,
    body('userId').isString().notEmpty().withMessage('userId is required'),
    body('role').optional().isIn(['ADMIN', 'PROJECT_MANAGER', 'DEVELOPER']),
  ],
  validate,
  requireProjectRole(...PROJECT_MANAGING_ROLES),
  projectController.addMember
);

router.delete(
  '/:id/members/:userId',
  authenticate,
  [idParam, memberUserIdParam],
  validate,
  requireProjectRole(...PROJECT_MANAGING_ROLES),
  projectController.removeMember
);

module.exports = router;
