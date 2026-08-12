export function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function initials(name) {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

// Human phrasing for an Activity row, e.g. { action: 'status', details: { from, to } }
export function describeActivity(activity) {
  const actor = activity.user?.name || 'Someone';
  const action = activity.action || 'updated';
  const details = activity.details || {};

  if (details.field) {
    const from = details.from ?? details.oldValue;
    const to = details.to ?? details.newValue;
    if (from !== undefined && to !== undefined) {
      return `${actor} changed ${details.field} from "${from}" to "${to}"`;
    }
    return `${actor} updated ${details.field}`;
  }

  return `${actor} ${action}`;
}
