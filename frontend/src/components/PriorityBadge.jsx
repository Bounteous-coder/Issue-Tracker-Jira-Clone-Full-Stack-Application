import React from 'react';
import { PRIORITY_LABELS } from '../utils/constants.js';

export default function PriorityBadge({ priority }) {
  if (!priority) return null;
  const cls = `badge badge--priority-${priority.toLowerCase()}`;
  return <span className={cls}>{PRIORITY_LABELS[priority] || priority}</span>;
}
