import React from 'react';
import { ISSUE_STATUSES, ISSUE_PRIORITIES, STATUS_LABELS, PRIORITY_LABELS } from '../utils/constants.js';

export default function FilterBar({ filters, onChange, onReset, members = [], labels = [] }) {
  function set(key) {
    return (e) => onChange({ [key]: e.target.value });
  }

  return (
    <div className="filter-bar">
      <div className="field filter-bar__search">
        <label htmlFor="filter-search">Search</label>
        <input
          id="filter-search"
          type="search"
          placeholder="Search issues…"
          value={filters.search}
          onChange={set('search')}
        />
      </div>

      <div className="field">
        <label htmlFor="filter-status">Status</label>
        <select id="filter-status" value={filters.status} onChange={set('status')}>
          <option value="">All</option>
          {ISSUE_STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s]}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label htmlFor="filter-priority">Priority</label>
        <select id="filter-priority" value={filters.priority} onChange={set('priority')}>
          <option value="">All</option>
          {ISSUE_PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {PRIORITY_LABELS[p]}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label htmlFor="filter-assignee">Assignee</label>
        <select id="filter-assignee" value={filters.assigneeId} onChange={set('assigneeId')}>
          <option value="">Anyone</option>
          {members.map((m) => (
            <option key={m.user?.id || m.id} value={m.user?.id || m.id}>
              {m.user?.name || m.name}
            </option>
          ))}
        </select>
      </div>

      {labels.length > 0 && (
        <div className="field">
          <label htmlFor="filter-label">Label</label>
          <select id="filter-label" value={filters.labelId} onChange={set('labelId')}>
            <option value="">Any</option>
            {labels.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="field">
        <label htmlFor="filter-sort">Sort by</label>
        <select
          id="filter-sort"
          value={`${filters.sortBy}:${filters.sortDir}`}
          onChange={(e) => {
            const [sortBy, sortDir] = e.target.value.split(':');
            onChange({ sortBy, sortDir });
          }}
        >
          <option value="createdAt:desc">Newest first</option>
          <option value="createdAt:asc">Oldest first</option>
          <option value="updatedAt:desc">Recently updated</option>
          <option value="updatedAt:asc">Least recently updated</option>
        </select>
      </div>

      <button type="button" className="btn btn-ghost btn-sm" onClick={onReset}>
        Reset
      </button>
    </div>
  );
}
