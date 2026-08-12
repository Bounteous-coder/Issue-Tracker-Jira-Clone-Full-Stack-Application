const prisma = require('../config/prisma');
const { AppError } = require('../middleware/errorHandler');
const { parsePagination, buildPaginationMeta } = require('../utils/pagination');

const PROJECT_MANAGING_ROLES = ['ADMIN', 'PROJECT_MANAGER'];

function serializeProject(project, membershipRole) {
  const { members, _count, ...rest } = project;
  return {
    ...rest,
    ...(membershipRole ? { role: membershipRole } : {}),
    ...(_count ? { memberCount: _count.members, issueCount: _count.issues } : {}),
  };
}

/** Projects the given user belongs to, paginated. */
async function listProjectsForUser(userId, query) {
  const { page, limit, skip, take } = parsePagination(query);

  const [memberships, total] = await Promise.all([
    prisma.projectMember.findMany({
      where: { userId },
      include: {
        project: {
          include: { _count: { select: { members: true, issues: true } } },
        },
      },
      orderBy: { project: { createdAt: 'desc' } },
      skip,
      take,
    }),
    prisma.projectMember.count({ where: { userId } }),
  ]);

  const data = memberships.map((m) => serializeProject(m.project, m.role));

  return { data, pagination: buildPaginationMeta({ page, limit, total }) };
}

async function createProject(userId, { name, description }) {
  const project = await prisma.$transaction(async (tx) => {
    const created = await tx.project.create({
      data: { name, description },
    });
    await tx.projectMember.create({
      data: { projectId: created.id, userId, role: 'ADMIN' },
    });
    return created;
  });

  return serializeProject({ ...project, _count: { members: 1, issues: 0 } }, 'ADMIN');
}

async function getProjectByIdOrThrow(projectId) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: {
      _count: { select: { members: true, issues: true } },
      members: {
        include: { user: { select: { id: true, name: true, email: true, role: true } } },
        orderBy: { joinedAt: 'asc' },
      },
    },
  });
  if (!project) throw new AppError(404, 'Project not found', 'NOT_FOUND');
  return project;
}

async function getProjectDetail(projectId, userId) {
  const project = await getProjectByIdOrThrow(projectId);
  const membership = project.members.find((m) => m.userId === userId);
  return {
    ...serializeProject(project, membership?.role),
    members: project.members.map((m) => ({
      id: m.id,
      userId: m.userId,
      role: m.role,
      joinedAt: m.joinedAt,
      user: m.user,
    })),
  };
}

async function updateProject(projectId, data) {
  await getProjectByIdOrThrow(projectId);
  const updated = await prisma.project.update({
    where: { id: projectId },
    data,
    include: { _count: { select: { members: true, issues: true } } },
  });
  return serializeProject(updated);
}

async function deleteProject(projectId) {
  await getProjectByIdOrThrow(projectId);
  await prisma.project.delete({ where: { id: projectId } });
}

/**
 * Verifies project existence + the user's membership (and optionally role).
 * Shared by issue/comment services, whose routes don't carry a `projectId`
 * route param for `requireProjectRole` to key off of.
 */
async function assertProjectMembership(projectId, userId, allowedRoles = []) {
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project) throw new AppError(404, 'Project not found', 'NOT_FOUND');

  const membership = await prisma.projectMember.findUnique({
    where: { userId_projectId: { userId, projectId } },
  });
  if (!membership) throw new AppError(403, 'Not a member of this project', 'FORBIDDEN');

  if (allowedRoles.length && !allowedRoles.includes(membership.role)) {
    throw new AppError(403, 'Insufficient project permissions', 'FORBIDDEN');
  }

  return membership;
}

async function addMember(projectId, { userId, role }) {
  await getProjectByIdOrThrow(projectId);

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new AppError(404, 'User not found', 'NOT_FOUND');

  const existing = await prisma.projectMember.findUnique({
    where: { userId_projectId: { userId, projectId } },
  });
  if (existing) throw new AppError(409, 'User is already a member of this project', 'CONFLICT');

  const membership = await prisma.projectMember.create({
    data: { projectId, userId, role: role || 'DEVELOPER' },
    include: { user: { select: { id: true, name: true, email: true, role: true } } },
  });

  return membership;
}

async function removeMember(projectId, userId) {
  await getProjectByIdOrThrow(projectId);

  const membership = await prisma.projectMember.findUnique({
    where: { userId_projectId: { userId, projectId } },
  });
  if (!membership) throw new AppError(404, 'Membership not found', 'NOT_FOUND');

  if (membership.role === 'ADMIN') {
    const adminCount = await prisma.projectMember.count({
      where: { projectId, role: 'ADMIN' },
    });
    if (adminCount <= 1) {
      throw new AppError(409, 'Cannot remove the last admin of a project', 'CONFLICT');
    }
  }

  await prisma.projectMember.delete({ where: { id: membership.id } });
}

module.exports = {
  PROJECT_MANAGING_ROLES,
  listProjectsForUser,
  createProject,
  getProjectDetail,
  getProjectByIdOrThrow,
  updateProject,
  deleteProject,
  assertProjectMembership,
  addMember,
  removeMember,
};
