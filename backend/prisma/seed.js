/**
 * Demo seed data for ProjectFlow.
 *
 * Run with `npm run seed` (from backend/) after `npx prisma migrate dev`.
 * Safe to re-run: it wipes existing rows (in FK-safe order) before reseeding.
 *
 * All seeded users share the password below so the demo is easy to log into.
 */
const prisma = require('../src/config/prisma');
const { hashPassword } = require('../src/utils/hash');

const DEMO_PASSWORD = 'Password123!';

async function main() {
  console.log('Clearing existing data...');
  await prisma.activity.deleteMany();
  await prisma.comment.deleteMany();
  await prisma.issueLabel.deleteMany();
  await prisma.issue.deleteMany();
  await prisma.label.deleteMany();
  await prisma.projectMember.deleteMany();
  await prisma.project.deleteMany();
  await prisma.user.deleteMany();

  console.log('Creating users...');
  const passwordHash = await hashPassword(DEMO_PASSWORD);

  const [numan, alice, bob, carol, dave, eve] = await Promise.all([
    prisma.user.create({
      data: {
        email: 'numansalahuddin@yahoo.com',
        password: passwordHash,
        name: 'Numan Salahuddin',
        role: 'ADMIN',
      },
    }),
    prisma.user.create({
      data: {
        email: 'alice@projectflow.dev',
        password: passwordHash,
        name: 'Alice Kim',
        role: 'PROJECT_MANAGER',
      },
    }),
    prisma.user.create({
      data: {
        email: 'bob@projectflow.dev',
        password: passwordHash,
        name: 'Bob Rivera',
        role: 'DEVELOPER',
      },
    }),
    prisma.user.create({
      data: {
        email: 'carol@projectflow.dev',
        password: passwordHash,
        name: 'Carol Nguyen',
        role: 'DEVELOPER',
      },
    }),
    prisma.user.create({
      data: {
        email: 'dave@projectflow.dev',
        password: passwordHash,
        name: 'Dave Okafor',
        role: 'PROJECT_MANAGER',
      },
    }),
    prisma.user.create({
      data: {
        email: 'eve@projectflow.dev',
        password: passwordHash,
        name: 'Eve Larsson',
        role: 'ADMIN',
      },
    }),
  ]);

  console.log('Creating projects...');
  const apollo = await prisma.project.create({
    data: {
      name: 'Project Apollo',
      description: 'Rebuild of the customer-facing web application.',
    },
  });
  const nova = await prisma.project.create({
    data: {
      name: 'Project Nova',
      description: 'Native mobile app for iOS and Android.',
    },
  });

  console.log('Creating project members...');
  await prisma.projectMember.createMany({
    data: [
      { userId: numan.id, projectId: apollo.id, role: 'ADMIN' },
      { userId: alice.id, projectId: apollo.id, role: 'PROJECT_MANAGER' },
      { userId: bob.id, projectId: apollo.id, role: 'DEVELOPER' },
      { userId: carol.id, projectId: apollo.id, role: 'DEVELOPER' },

      { userId: eve.id, projectId: nova.id, role: 'ADMIN' },
      { userId: dave.id, projectId: nova.id, role: 'PROJECT_MANAGER' },
      { userId: carol.id, projectId: nova.id, role: 'DEVELOPER' },
      { userId: numan.id, projectId: nova.id, role: 'PROJECT_MANAGER' },
    ],
  });

  console.log('Creating labels...');
  const [bugApollo, featureApollo, docsApollo, bugNova, uxNova] = await Promise.all([
    prisma.label.create({ data: { name: 'bug', color: '#e5484d', projectId: apollo.id } }),
    prisma.label.create({ data: { name: 'feature', color: '#30a46c', projectId: apollo.id } }),
    prisma.label.create({ data: { name: 'docs', color: '#6e56cf', projectId: apollo.id } }),
    prisma.label.create({ data: { name: 'bug', color: '#e5484d', projectId: nova.id } }),
    prisma.label.create({ data: { name: 'ux', color: '#0091ff', projectId: nova.id } }),
  ]);

  console.log('Creating issues...');
  const apolloIssues = await Promise.all([
    prisma.issue.create({
      data: {
        title: 'Login page throws 500 on empty password',
        description: 'Submitting the login form with an empty password crashes the server.',
        status: 'TODO',
        priority: 'CRITICAL',
        projectId: apollo.id,
        reporterId: alice.id,
        assigneeId: bob.id,
        dueDate: new Date('2026-08-20'),
      },
    }),
    prisma.issue.create({
      data: {
        title: 'Add dark mode toggle',
        description: 'Users have requested a dark mode option in settings.',
        status: 'IN_PROGRESS',
        priority: 'MEDIUM',
        projectId: apollo.id,
        reporterId: numan.id,
        assigneeId: carol.id,
        dueDate: new Date('2026-09-01'),
      },
    }),
    prisma.issue.create({
      data: {
        title: 'Set up CI pipeline for backend',
        description: 'Run lint + tests on every pull request.',
        status: 'IN_REVIEW',
        priority: 'HIGH',
        projectId: apollo.id,
        reporterId: alice.id,
        assigneeId: bob.id,
      },
    }),
    prisma.issue.create({
      data: {
        title: 'Write API documentation',
        description: 'Document all REST endpoints for the frontend team.',
        status: 'DONE',
        priority: 'LOW',
        projectId: apollo.id,
        reporterId: numan.id,
        assigneeId: alice.id,
      },
    }),
    prisma.issue.create({
      data: {
        title: 'Investigate flaky checkout tests',
        description: 'Checkout e2e tests fail intermittently in CI.',
        status: 'TODO',
        priority: 'HIGH',
        projectId: apollo.id,
        reporterId: bob.id,
      },
    }),
  ]);

  const novaIssues = await Promise.all([
    prisma.issue.create({
      data: {
        title: 'Crash on app launch (Android 14)',
        description: 'App crashes immediately on launch for Android 14 devices.',
        status: 'IN_PROGRESS',
        priority: 'CRITICAL',
        projectId: nova.id,
        reporterId: dave.id,
        assigneeId: carol.id,
        dueDate: new Date('2026-08-15'),
      },
    }),
    prisma.issue.create({
      data: {
        title: 'Redesign onboarding flow',
        description: 'Simplify the first-run onboarding to 3 screens.',
        status: 'TODO',
        priority: 'MEDIUM',
        projectId: nova.id,
        reporterId: eve.id,
        assigneeId: dave.id,
      },
    }),
    prisma.issue.create({
      data: {
        title: 'Add push notification support',
        description: 'Integrate FCM/APNs for issue-assignment notifications.',
        status: 'TODO',
        priority: 'MEDIUM',
        projectId: nova.id,
        reporterId: numan.id,
      },
    }),
    prisma.issue.create({
      data: {
        title: 'Polish empty states',
        description: 'Empty issue lists and dashboards need friendlier illustrations.',
        status: 'DONE',
        priority: 'LOW',
        projectId: nova.id,
        reporterId: eve.id,
        assigneeId: carol.id,
      },
    }),
  ]);

  console.log('Attaching labels to issues...');
  await prisma.issueLabel.createMany({
    data: [
      { issueId: apolloIssues[0].id, labelId: bugApollo.id },
      { issueId: apolloIssues[1].id, labelId: featureApollo.id },
      { issueId: apolloIssues[2].id, labelId: featureApollo.id },
      { issueId: apolloIssues[3].id, labelId: docsApollo.id },
      { issueId: apolloIssues[4].id, labelId: bugApollo.id },
      { issueId: novaIssues[0].id, labelId: bugNova.id },
      { issueId: novaIssues[1].id, labelId: uxNova.id },
      { issueId: novaIssues[3].id, labelId: uxNova.id },
    ],
  });

  console.log('Creating comments...');
  await prisma.comment.createMany({
    data: [
      {
        issueId: apolloIssues[0].id,
        authorId: bob.id,
        content: 'Reproduced locally — the validator throws before the empty check runs.',
      },
      {
        issueId: apolloIssues[0].id,
        authorId: alice.id,
        content: 'Please prioritize, this is blocking QA sign-off.',
      },
      {
        issueId: apolloIssues[1].id,
        authorId: carol.id,
        content: 'Draft palette is in Figma, starting implementation.',
      },
      {
        issueId: novaIssues[0].id,
        authorId: carol.id,
        content: 'Looks like a native crash in the notification permission handler.',
      },
    ],
  });

  console.log('Creating activity log entries...');
  await prisma.activity.createMany({
    data: [
      {
        issueId: apolloIssues[0].id,
        userId: alice.id,
        action: 'ISSUE_CREATED',
        details: { status: 'TODO', priority: 'CRITICAL' },
      },
      {
        issueId: apolloIssues[0].id,
        userId: bob.id,
        action: 'COMMENT_ADDED',
        details: null,
      },
      {
        issueId: apolloIssues[1].id,
        userId: numan.id,
        action: 'ISSUE_CREATED',
        details: { status: 'TODO', priority: 'MEDIUM' },
      },
      {
        issueId: apolloIssues[1].id,
        userId: carol.id,
        action: 'STATUS_CHANGED',
        details: { from: 'TODO', to: 'IN_PROGRESS' },
      },
      {
        issueId: apolloIssues[3].id,
        userId: alice.id,
        action: 'STATUS_CHANGED',
        details: { from: 'IN_REVIEW', to: 'DONE' },
      },
      {
        issueId: novaIssues[0].id,
        userId: dave.id,
        action: 'ISSUE_CREATED',
        details: { status: 'TODO', priority: 'CRITICAL' },
      },
      {
        issueId: novaIssues[0].id,
        userId: carol.id,
        action: 'ASSIGNEE_CHANGED',
        details: { to: carol.id },
      },
    ],
  });

  console.log('Seed complete.');
  console.log(`Demo login password for all users: ${DEMO_PASSWORD}`);
  console.log(
    'Seeded users:',
    [numan, alice, bob, carol, dave, eve].map((u) => `${u.email} (${u.role})`).join(', ')
  );
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
