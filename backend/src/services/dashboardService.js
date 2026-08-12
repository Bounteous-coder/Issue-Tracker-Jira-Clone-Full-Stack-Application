const prisma = require('../config/prisma');
const activityService = require('./activityService');

const PRIORITY_VALUES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const STATUS_VALUES = ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE'];
const RECENT_ACTIVITY_LIMIT = 10;

function zeroFilledCounts(values, groups, keyField) {
  const result = {};
  for (const value of values) {
    const match = groups.find((g) => g[keyField] === value);
    result[value] = match ? match._count._all : 0;
  }
  return result;
}

async function getDashboard(userId) {
  const memberships = await prisma.projectMember.findMany({
    where: { userId },
    select: { projectId: true },
  });
  const projectIds = memberships.map((m) => m.projectId);

  if (projectIds.length === 0) {
    return {
      totalIssues: 0,
      openIssues: 0,
      completedIssues: 0,
      byPriority: Object.fromEntries(PRIORITY_VALUES.map((p) => [p, 0])),
      byStatus: Object.fromEntries(STATUS_VALUES.map((s) => [s, 0])),
      assignedToMe: 0,
      recentActivity: [],
    };
  }

  const scopedWhere = { projectId: { in: projectIds } };

  const [
    totalIssues,
    completedIssues,
    assignedToMe,
    priorityGroups,
    statusGroups,
    recentActivity,
  ] = await Promise.all([
    prisma.issue.count({ where: scopedWhere }),
    prisma.issue.count({ where: { ...scopedWhere, status: 'DONE' } }),
    prisma.issue.count({ where: { ...scopedWhere, assigneeId: userId } }),
    prisma.issue.groupBy({ by: ['priority'], where: scopedWhere, _count: { _all: true } }),
    prisma.issue.groupBy({ by: ['status'], where: scopedWhere, _count: { _all: true } }),
    activityService.listRecentForProjects(projectIds, RECENT_ACTIVITY_LIMIT),
  ]);

  return {
    totalIssues,
    openIssues: totalIssues - completedIssues,
    completedIssues,
    byPriority: zeroFilledCounts(PRIORITY_VALUES, priorityGroups, 'priority'),
    byStatus: zeroFilledCounts(STATUS_VALUES, statusGroups, 'status'),
    assignedToMe,
    recentActivity,
  };
}

module.exports = { getDashboard };
