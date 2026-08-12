const issueService = require('../services/issueService');
const projectService = require('../services/projectService');
const { AppError } = require('../middleware/errorHandler');
const asyncHandler = require('../utils/asyncHandler');

// --- Nested under /api/projects/:projectId/issues (requireProjectRole() already ran) ---

const listIssues = asyncHandler(async (req, res) => {
  const result = await issueService.listIssues(req.params.projectId, req.query);
  res.status(200).json(result);
});

const createIssue = asyncHandler(async (req, res) => {
  const issue = await issueService.createIssue(req.params.projectId, req.user.id, req.body);
  res.status(201).json(issue);
});

// --- Top-level /api/issues/:id — authorization resolved here since the route
// carries no projectId param for requireProjectRole to key off of. ---

const getIssue = asyncHandler(async (req, res) => {
  const auth = await issueService.getIssueForAuth(req.params.id);
  await projectService.assertProjectMembership(auth.projectId, req.user.id);

  const issue = await issueService.getIssueDetail(req.params.id);
  res.status(200).json(issue);
});

const updateIssue = asyncHandler(async (req, res) => {
  const auth = await issueService.getIssueForAuth(req.params.id);
  await projectService.assertProjectMembership(auth.projectId, req.user.id);

  const issue = await issueService.updateIssue(req.params.id, req.user.id, req.body);
  res.status(200).json(issue);
});

const deleteIssue = asyncHandler(async (req, res) => {
  const auth = await issueService.getIssueForAuth(req.params.id);
  const membership = await projectService.assertProjectMembership(auth.projectId, req.user.id);

  const canDelete =
    projectService.PROJECT_MANAGING_ROLES.includes(membership.role) ||
    auth.reporterId === req.user.id;
  if (!canDelete) {
    throw new AppError(
      403,
      'Only the project ADMIN/PROJECT_MANAGER or the reporter may delete this issue',
      'FORBIDDEN'
    );
  }

  await issueService.deleteIssue(req.params.id);
  res.status(204).send();
});

const getIssueActivity = asyncHandler(async (req, res) => {
  const auth = await issueService.getIssueForAuth(req.params.id);
  await projectService.assertProjectMembership(auth.projectId, req.user.id);

  const activity = await issueService.getIssueActivity(req.params.id);
  res.status(200).json({ data: activity });
});

module.exports = {
  listIssues,
  createIssue,
  getIssue,
  updateIssue,
  deleteIssue,
  getIssueActivity,
};
