const prisma = require('../config/prisma');
const { AppError } = require('../middleware/errorHandler');

function serializeLabel(label) {
  return {
    id: label.id,
    name: label.name,
    color: label.color,
    projectId: label.projectId,
    createdAt: label.createdAt,
  };
}

/** Labels for a project, alphabetical by name. Caller's membership is
 * already verified by `requireProjectRole()` on the route. */
async function listLabelsForProject(projectId) {
  const labels = await prisma.label.findMany({
    where: { projectId },
    orderBy: { name: 'asc' },
  });
  return { data: labels.map(serializeLabel) };
}

async function createLabel(projectId, { name, color }) {
  const existing = await prisma.label.findUnique({
    where: { projectId_name: { projectId, name } },
  });
  if (existing) {
    throw new AppError(409, 'A label with this name already exists in this project', 'CONFLICT');
  }

  const label = await prisma.label.create({
    data: { projectId, name, ...(color ? { color } : {}) },
  });
  return serializeLabel(label);
}

async function getLabelByIdOrThrow(projectId, labelId) {
  const label = await prisma.label.findUnique({ where: { id: labelId } });
  if (!label || label.projectId !== projectId) {
    throw new AppError(404, 'Label not found', 'NOT_FOUND');
  }
  return label;
}

async function deleteLabel(projectId, labelId) {
  await getLabelByIdOrThrow(projectId, labelId);
  await prisma.label.delete({ where: { id: labelId } });
}

module.exports = {
  listLabelsForProject,
  createLabel,
  getLabelByIdOrThrow,
  deleteLabel,
};
