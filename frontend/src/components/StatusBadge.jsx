import React from 'react';
import { STATUS_LABELS } from '../utils/constants.js';

export default function StatusBadge({ status }) {
  if (!status) return null;
  const cls = `badge badge--status-${status.toLowerCase()}`;
  return <span className={cls}>{STATUS_LABELS[status] || status}</span>;
}
