const labelService = require('../services/labelService');
const asyncHandler = require('../utils/asyncHandler');

// --- Nested under /api/projects/:projectId/labels (requireProjectRole() already ran) ---

const listLabels = asyncHandler(async (req, res) => {
  const result = await labelService.listLabelsForProject(req.params.projectId);
  res.status(200).json(result);
});

const createLabel = asyncHandler(async (req, res) => {
  const { name, color } = req.body;
  const label = await labelService.createLabel(req.params.projectId, { name, color });
  res.status(201).json(label);
});

const deleteLabel = asyncHandler(async (req, res) => {
  await labelService.deleteLabel(req.params.projectId, req.params.id);
  res.status(204).send();
});

module.exports = { listLabels, createLabel, deleteLabel };
