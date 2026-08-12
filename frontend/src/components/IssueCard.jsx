import React from 'react';
import { Link } from 'react-router-dom';
import StatusBadge from './StatusBadge.jsx';
import PriorityBadge from './PriorityBadge.jsx';
import LabelChip from './LabelChip.jsx';
import { initials, formatDate } from '../utils/format.js';

export default function IssueCard({ issue, showStatus = false }) {
  return (
    <Link to={`/issues/${issue.id}`} className="issue-card">
      <span className="issue-card__title">{issue.title}</span>
      <div className="issue-card__meta">
        {showStatus && <StatusBadge status={issue.status} />}
        <PriorityBadge priority={issue.priority} />
        {(issue.labels || []).slice(0, 3).map((l) => (
          <LabelChip key={l.id} label={l.label || l} />
        ))}
      </div>
      <div className="issue-card__footer">
        <span>{issue.dueDate ? `Due ${formatDate(issue.dueDate)}` : 'No due date'}</span>
        {issue.assignee ? (
          <span className="avatar" title={issue.assignee.name}>
            {initials(issue.assignee.name)}
          </span>
        ) : (
          <span className="avatar" title="Unassigned">
            —
          </span>
        )}
      </div>
    </Link>
  );
}
