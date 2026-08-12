const commentService = require('../services/commentService');
const issueService = require('../services/issueService');
const projectService = require('../services/projectService');
const asyncHandler = require('../utils/asyncHandler');

const listComments = asyncHandler(async (req, res) => {
  const auth = await issueService.getIssueForAuth(req.params.issueId);
  await projectService.assertProjectMembership(auth.projectId, req.user.id);

  const result = await commentService.listComments(req.params.issueId, req.query);
  res.status(200).json(result);
});

const createComment = asyncHandler(async (req, res) => {
  const auth = await issueService.getIssueForAuth(req.params.issueId);
  await projectService.assertProjectMembership(auth.projectId, req.user.id);

  const comment = await commentService.createComment(req.params.issueId, req.user.id, req.body.content);
  res.status(201).json(comment);
});

module.exports = { listComments, createComment };
