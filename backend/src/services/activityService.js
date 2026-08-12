const prisma = require('../config/prisma');

/**
 * Writes a single Activity row. Pass `client` (a $transaction callback's
 * `tx`) to keep the write atomic with the issue mutation that caused it;
 * defaults to the module-level Prisma client otherwise.
 */
async function recordActivity({ issueId, userId, action, details }, client = prisma) {
  return client.activity.create({
    data: { issueId, userId, action, details: details === undefined ? undefined : details },
  });
}

/** Bulk variant of recordActivity, used when a single PATCH changes several fields. */
async function recordActivities(entries, client = prisma) {
  if (!entries || entries.length === 0) return { count: 0 };
  return client.activity.createMany({
    data: entries.map((e) => ({
      issueId: e.issueId,
      userId: e.userId,
      action: e.action,
      details: e.details === undefined ? undefined : e.details,
    })),
  });
}

/** Newest-first activity feed for a single issue. */
async function listByIssue(issueId, client = prisma) {
  return client.activity.findMany({
    where: { issueId },
    include: {
      user: { select: { id: true, name: true, email: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
}

/** Newest-first activity feed across a set of projects, for the dashboard. */
async function listRecentForProjects(projectIds, limit = 10, client = prisma) {
  if (!projectIds || projectIds.length === 0) return [];
  return client.activity.findMany({
    where: { issue: { projectId: { in: projectIds } } },
    include: {
      user: { select: { id: true, name: true, email: true } },
      issue: { select: { id: true, title: true, projectId: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: limit,
  });
}

module.exports = { recordActivity, recordActivities, listByIssue, listRecentForProjects };
