const express = require('express');
const cors = require('cors');
const morgan = require('morgan');

const projectRoutes = require('./routes/projectRoutes');
const issueRoutes = require('./routes/issueRoutes');
const commentRoutes = require('./routes/commentRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');

const app = express();

app.use(cors({ origin: process.env.FRONTEND_URL || '*' }));
app.use(express.json());
app.use(morgan(process.env.NODE_ENV === 'test' ? 'tiny' : 'dev'));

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
app.use('/api/issues/:issueId/comments', commentRoutes);
app.use('/api', dashboardRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
