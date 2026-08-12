const projectService = require('../services/projectService');
const asyncHandler = require('../utils/asyncHandler');

const listProjects = asyncHandler(async (req, res) => {
  const result = await projectService.listProjectsForUser(req.user.id, req.query);
  res.status(200).json(result);
});

const createProject = asyncHandler(async (req, res) => {
  const { name, description } = req.body;
  const project = await projectService.createProject(req.user.id, { name, description });
  res.status(201).json(project);
});

const getProject = asyncHandler(async (req, res) => {
  const project = await projectService.getProjectDetail(req.params.id, req.user.id);
  res.status(200).json(project);
});

const updateProject = asyncHandler(async (req, res) => {
  const data = {};
  if (req.body.name !== undefined) data.name = req.body.name;
  if (req.body.description !== undefined) data.description = req.body.description;

  const project = await projectService.updateProject(req.params.id, data);
  res.status(200).json(project);
});

const deleteProject = asyncHandler(async (req, res) => {
  await projectService.deleteProject(req.params.id);
  res.status(204).send();
});

const addMember = asyncHandler(async (req, res) => {
  const { userId, role } = req.body;
  const membership = await projectService.addMember(req.params.id, { userId, role });
  res.status(201).json(membership);
});

const removeMember = asyncHandler(async (req, res) => {
  await projectService.removeMember(req.params.id, req.params.userId);
  res.status(204).send();
});

module.exports = {
  listProjects,
  createProject,
  getProject,
  updateProject,
  deleteProject,
  addMember,
  removeMember,
};
