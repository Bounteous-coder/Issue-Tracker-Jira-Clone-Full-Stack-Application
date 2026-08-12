import React from 'react';
import { Link } from 'react-router-dom';
import { useDashboard } from '../hooks/useDashboard.js';
import { useAuth } from '../hooks/useAuth.js';
import ActivityFeed from '../components/ActivityFeed.jsx';
import { STATUS_LABELS, PRIORITY_LABELS } from '../utils/constants.js';

function BarList({ counts, labels, total }) {
  return (
    <div>
      {Object.keys(labels).map((key) => {
        const count = counts?.[key] || 0;
        const pct = total > 0 ? Math.round((count / total) * 100) : 0;
        return (
          <div className="bar-row" key={key}>
            <span>{labels[key]}</span>
            <span className="bar-row__track">
              <span className="bar-row__fill" style={{ width: `${pct}%` }} />
            </span>
            <span>{count}</span>
          </div>
        );
      })}
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const { data, loading, error } = useDashboard();

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Welcome back{user?.name ? `, ${user.name.split(' ')[0]}` : ''}</h1>
          <p className="page-header__meta">Here's what's happening across your projects.</p>
        </div>
        <Link to="/projects" className="btn btn-primary">
          View projects
        </Link>
      </div>

      {loading && <p className="state-message">Loading dashboard…</p>}
      {error && <p className="state-message state-message--error">{error}</p>}

      {data && (
        <>
          <div className="stat-grid">
            <div className="stat-card">
              <div className="stat-card__label">Total issues</div>
              <div className="stat-card__value">{data.totalIssues ?? 0}</div>
            </div>
            <div className="stat-card">
              <div className="stat-card__label">Open issues</div>
              <div className="stat-card__value">{data.openIssues ?? 0}</div>
            </div>
            <div className="stat-card">
              <div className="stat-card__label">Completed</div>
              <div className="stat-card__value">{data.completedIssues ?? 0}</div>
            </div>
            <div className="stat-card">
              <div className="stat-card__label">Assigned to me</div>
              <div className="stat-card__value">{data.assignedToMe ?? 0}</div>
            </div>
          </div>

          <div className="dashboard-columns">
            <div className="card">
              <h2>By status</h2>
              <BarList counts={data.byStatus} labels={STATUS_LABELS} total={data.totalIssues || 0} />
            </div>
            <div className="card">
              <h2>By priority</h2>
              <BarList counts={data.byPriority} labels={PRIORITY_LABELS} total={data.totalIssues || 0} />
            </div>
          </div>

          <div className="card" style={{ marginTop: 'var(--space-4)' }}>
            <h2>Recent activity</h2>
            <ActivityFeed activities={data.recentActivity || []} emptyMessage="No recent activity." />
          </div>
        </>
      )}
    </div>
  );
}
