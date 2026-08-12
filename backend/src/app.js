const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const helmet = require('helmet');

const projectRoutes = require('./routes/projectRoutes');
const issueRoutes = require('./routes/issueRoutes');
const commentRoutes = require('./routes/commentRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const labelRoutes = require('./routes/labelRoutes');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');
const { apiLimiter } = require('./middleware/rateLimiter');

const app = express();

app.use(helmet());
app.use(cors({ origin: process.env.FRONTEND_URL || '*' }));
app.use(express.json());
app.use(morgan(process.env.NODE_ENV === 'test' ? 'tiny' : 'dev'));
// Defense-in-depth: a light rate limit across the whole API surface. The
// stricter, more consequential limiter lives on POST /api/auth/login and
// POST /api/auth/register specifically (see routes/authRoutes.js) to blunt
// credential-stuffing/brute-force attempts without hurting normal usage.
app.use('/api', apiLimiter);

// `authRoutes` belongs to the parallel db-auth lane and isn't present in this
// worktree yet. Requiring it defensively means app.js needs no changes at
// merge time — the real routes just start being mounted once the file lands.
let authRoutes = null;
try {
  // eslint-disable-next-line global-require
  authRoutes = require('./routes/authRoutes');
} catch (err) {
  if (err.code !== 'MODULE_NOT_FOUND') throw err;
}
if (authRoutes) {
  app.use('/api/auth', authRoutes);
}

app.use('/api/projects', projectRoutes);
// issueRoutes owns both /api/projects/:projectId/issues (nested) and the
// top-level /api/issues/* paths, so it's mounted at the bare /api prefix.
app.use('/api', issueRoutes);
app.use('/api/projects/:projectId/labels', labelRoutes);
app.use('/api/issues/:issueId/comments', commentRoutes);
app.use('/api', dashboardRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
