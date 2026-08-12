const prisma = require('../config/prisma');
const { AppError } = require('../middleware/errorHandler');
const { parsePagination, buildPaginationMeta } = require('../utils/pagination');
const activityService = require('./activityService');

const SORTABLE_FIELDS = ['createdAt', 'updatedAt'];
const SCALAR_PATCH_FIELDS = ['title', 'description', 'status', 'priority', 'dueDate'];

const issueInclude = {
  reporter: { select: { id: true, name: true, email: true, role: true } },
  assignee: { select: { id: true, name: true, email: true, role: true } },
  labels: { include: { label: true } },
  _count: { select: { comments: true } },
};

const issueDetailInclude = {
  ...issueInclude,
  comments: {
    include: { author: { select: { id: true, name: true, email: true } } },
    orderBy: { createdAt: 'asc' },
  },
};

function serializeIssue(issue) {
  if (!issue) return issue;
  const { labels, _count, ...rest } = issue;
  return {
    ...rest,
    labels: labels ? labels.map((l) => l.label) : undefined,
    commentCount: _count ? _count.comments : undefined,
  };
}

/** Lightweight fetch used purely for authorization decisions upstream. */
async function getIssueForAuth(issueId) {
  const issue = await prisma.issue.findUnique({
    where: { id: issueId },
    select: { id: true, projectId: true, reporterId: true },
  });
  if (!issue) throw new AppError(404, 'Issue not found', 'NOT_FOUND');
  return issue;
}

async function listIssues(projectId, query) {
  const { page, limit, skip, take } = parsePagination(query);

  const sortBy = SORTABLE_FIELDS.includes(query.sortBy) ? query.sortBy : 'createdAt';
  const sortDir = query.sortDir === 'asc' ? 'asc' : 'desc';

  const where = { projectId };

  if (query.search) {
    where.OR = [
      { title: { contains: query.search, mode: 'insensitive' } },
      { description: { contains: query.search, mode: 'insensitive' } },
    ];
  }
  if (query.status) where.status = query.status;
  if (query.priority) where.priority = query.priority;
  if (query.assigneeId) where.assigneeId = query.assigneeId;
  if (query.labelId) where.labels = { some: { labelId: query.labelId } };

  const [issues, total] = await Promise.all([
    prisma.issue.findMany({
      where,
      include: issueInclude,
      orderBy: { [sortBy]: sortDir },
      skip,
      take,
    }),
    prisma.issue.count({ where }),
  ]);

  return {
    data: issues.map(serializeIssue),
    pagination: buildPaginationMeta({ page, limit, total }),
  };
}

async function validateLabelIds(projectId, labelIds) {
  if (!labelIds || labelIds.length === 0) return [];
  const unique = [...new Set(labelIds)];
  const found = await prisma.label.findMany({
    where: { id: { in: unique }, projectId },
    select: { id: true },
  });
  if (found.length !== unique.length) {
    throw new AppError(400, 'One or more labelIds are invalid for this project', 'BAD_REQUEST');
  }
  return unique;
}

async function validateAssignee(assigneeId) {
  if (!assigneeId) return;
  const user = await prisma.user.findUnique({ where: { id: assigneeId } });
  if (!user) throw new AppError(400, 'assigneeId does not reference an existing user', 'BAD_REQUEST');
}

async function createIssue(projectId, reporterId, body) {
  const { title, description, priority, assigneeId, dueDate, labelIds } = body;

  await validateAssignee(assigneeId);
  const validLabelIds = await validateLabelIds(projectId, labelIds);

  const issue = await prisma.$transaction(async (tx) => {
    const created = await tx.issue.create({
      data: {
        title,
        description,
        priority: priority || 'MEDIUM',
        status: 'TODO',
        projectId,
        reporterId,
        assigneeId: assigneeId || null,
        dueDate: dueDate ? new Date(dueDate) : null,
        labels: validLabelIds.length
          ? { create: validLabelIds.map((labelId) => ({ labelId })) }
          : undefined,
      },
      include: issueInclude,
    });

    await activityService.recordActivity(
      { issueId: created.id, userId: reporterId, action: 'created', details: { title } },
      tx
    );

    return created;
  });

  return serializeIssue(issue);
}

async function getIssueDetail(issueId) {
  const issue = await prisma.issue.findUnique({
    where: { id: issueId },
    include: issueDetailInclude,
  });
  if (!issue) throw new AppError(404, 'Issue not found', 'NOT_FOUND');
  return serializeIssue(issue);
}

async function updateIssue(issueId, userId, body) {
  const current = await prisma.issue.findUnique({
    where: { id: issueId },
    include: { labels: true },
  });
  if (!current) throw new AppError(404, 'Issue not found', 'NOT_FOUND');

  if (body.assigneeId !== undefined) await validateAssignee(body.assigneeId);

  let nextLabelIds;
  if (body.labelIds !== undefined) {
    nextLabelIds = await validateLabelIds(current.projectId, body.labelIds);
  }

  const data = {};
  const activityEntries = [];

  for (const field of SCALAR_PATCH_FIELDS) {
    if (body[field] === undefined) continue;
    const nextValue = field === 'dueDate'
      ? (body.dueDate ? new Date(body.dueDate) : null)
      : body[field];
    const currentValue = current[field];

    const changed = field === 'dueDate'
      ? String(currentValue ?? '') !== String(nextValue ?? '')
      : currentValue !== nextValue;

    if (changed) {
      data[field] = nextValue;
      activityEntries.push({
        issueId,
        userId,
        action: `${field}_changed`,
        details: { from: currentValue, to: nextValue },
      });
    }
  }

  if (body.assigneeId !== undefined) {
    const nextAssigneeId = body.assigneeId || null;
    if (nextAssigneeId !== current.assigneeId) {
      data.assigneeId = nextAssigneeId;
      activityEntries.push({
        issueId,
        userId,
        action: 'assignee_changed',
        details: { from: current.assigneeId, to: nextAssigneeId },
      });
    }
  }

  let labelDiff = null;
  if (nextLabelIds !== undefined) {
    const currentLabelIds = current.labels.map((l) => l.labelId).sort();
    const sortedNext = [...nextLabelIds].sort();
    const isSame =
      currentLabelIds.length === sortedNext.length &&
      currentLabelIds.every((id, i) => id === sortedNext[i]);

    if (!isSame) {
      labelDiff = {
        added: nextLabelIds.filter((id) => !currentLabelIds.includes(id)),
        removed: currentLabelIds.filter((id) => !nextLabelIds.includes(id)),
      };
      activityEntries.push({
        issueId,
        userId,
        action: 'labels_changed',
        details: labelDiff,
      });
    }
  }

  if (Object.keys(data).length === 0 && !labelDiff) {
    // Nothing actually changed; return current state without writing activity.
    return getIssueDetail(issueId);
  }

  await prisma.$transaction(async (tx) => {
    if (Object.keys(data).length > 0) {
      await tx.issue.update({ where: { id: issueId }, data });
    } else {
      // Still bump updatedAt if only labels changed.
      await tx.issue.update({ where: { id: issueId }, data: { updatedAt: new Date() } });
    }

    if (labelDiff) {
      if (labelDiff.removed.length) {
        await tx.issueLabel.deleteMany({
          where: { issueId, labelId: { in: labelDiff.removed } },
        });
      }
      if (labelDiff.added.length) {
        await tx.issueLabel.createMany({
          data: labelDiff.added.map((labelId) => ({ issueId, labelId })),
        });
      }
    }

    await activityService.recordActivities(activityEntries, tx);
  });

  return getIssueDetail(issueId);
}

async function deleteIssue(issueId) {
  const issue = await prisma.issue.findUnique({ where: { id: issueId } });
  if (!issue) throw new AppError(404, 'Issue not found', 'NOT_FOUND');
  await prisma.issue.delete({ where: { id: issueId } });
}

async function getIssueActivity(issueId) {
  const issue = await prisma.issue.findUnique({ where: { id: issueId }, select: { id: true } });
  if (!issue) throw new AppError(404, 'Issue not found', 'NOT_FOUND');
  return activityService.listByIssue(issueId);
}

module.exports = {
  getIssueForAuth,
  listIssues,
  createIssue,
  getIssueDetail,
  updateIssue,
  deleteIssue,
  getIssueActivity,
};
