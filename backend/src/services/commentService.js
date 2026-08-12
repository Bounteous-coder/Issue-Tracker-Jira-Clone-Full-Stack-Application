const prisma = require('../config/prisma');
const { AppError } = require('../middleware/errorHandler');
const { parsePagination, buildPaginationMeta } = require('../utils/pagination');
const activityService = require('./activityService');

const authorSelect = { select: { id: true, name: true, email: true } };

async function listComments(issueId, query) {
  const { page, limit, skip, take } = parsePagination(query);

  const [comments, total] = await Promise.all([
    prisma.comment.findMany({
      where: { issueId },
      include: { author: authorSelect },
      orderBy: { createdAt: 'asc' },
      skip,
      take,
    }),
    prisma.comment.count({ where: { issueId } }),
  ]);

  return { data: comments, pagination: buildPaginationMeta({ page, limit, total }) };
}

async function createComment(issueId, authorId, content) {
  const issue = await prisma.issue.findUnique({ where: { id: issueId }, select: { id: true } });
  if (!issue) throw new AppError(404, 'Issue not found', 'NOT_FOUND');

  const comment = await prisma.$transaction(async (tx) => {
    const created = await tx.comment.create({
      data: { issueId, authorId, content },
      include: { author: authorSelect },
    });

    await activityService.recordActivity(
      { issueId, userId: authorId, action: 'commented', details: { commentId: created.id } },
      tx
    );

    return created;
  });

  return comment;
}

module.exports = { listComments, createComment };
