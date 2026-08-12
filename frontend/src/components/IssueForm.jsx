import React, { useState } from 'react';
import { ISSUE_STATUSES, ISSUE_PRIORITIES, STATUS_LABELS, PRIORITY_LABELS } from '../utils/constants.js';

const EMPTY = {
  title: '',
  description: '',
  status: 'TODO',
  priority: 'MEDIUM',
  assigneeId: '',
  dueDate: '',
  labelIds: [],
};

// Shared create/edit form for an issue. Pass `showStatus` to expose the status
// field (create always defaults to TODO server-side, so we only show it in edit).
export default function IssueForm({
  initialValues,
  members = [],
  labels = [],
  onSubmit,
  onCancel,
  submitLabel = 'Save',
  showStatus = false,
}) {
  const [values, setValues] = useState({ ...EMPTY, ...initialValues });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  function setField(key, value) {
    setValues((prev) => ({ ...prev, [key]: value }));
  }

  function toggleLabel(labelId) {
    setValues((prev) => ({
      ...prev,
      labelIds: prev.labelIds.includes(labelId)
        ? prev.labelIds.filter((id) => id !== labelId)
        : [...prev.labelIds, labelId],
    }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!values.title.trim()) {
      setError('Title is required');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const payload = {
        title: values.title.trim(),
        description: values.description || undefined,
        priority: values.priority,
        assigneeId: values.assigneeId || null,
        dueDate: values.dueDate || null,
        labelIds: values.labelIds,
      };
      if (showStatus) payload.status = values.status;
      await onSubmit(payload);
    } catch (err) {
      setError(err.message || 'Failed to save issue');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="stack">
      {error && <div className="form-error-banner">{error}</div>}

      <div className="field">
        <label htmlFor="issue-title">Title</label>
        <input
          id="issue-title"
          type="text"
          value={values.title}
          onChange={(e) => setField('title', e.target.value)}
          placeholder="Short summary of the issue"
          autoFocus
        />
      </div>

      <div className="field">
        <label htmlFor="issue-description">Description</label>
        <textarea
          id="issue-description"
          value={values.description || ''}
          onChange={(e) => setField('description', e.target.value)}
          placeholder="Add more detail…"
        />
      </div>

      <div className="form-grid">
        {showStatus && (
          <div className="field">
            <label htmlFor="issue-status">Status</label>
            <select id="issue-status" value={values.status} onChange={(e) => setField('status', e.target.value)}>
              {ISSUE_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="field">
          <label htmlFor="issue-priority">Priority</label>
          <select id="issue-priority" value={values.priority} onChange={(e) => setField('priority', e.target.value)}>
            {ISSUE_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {PRIORITY_LABELS[p]}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="issue-assignee">Assignee</label>
          <select
            id="issue-assignee"
            value={values.assigneeId || ''}
            onChange={(e) => setField('assigneeId', e.target.value)}
          >
            <option value="">Unassigned</option>
            {members.map((m) => (
              <option key={m.user?.id || m.id} value={m.user?.id || m.id}>
                {m.user?.name || m.name}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="issue-due-date">Due date</label>
          <input
            id="issue-due-date"
            type="date"
            value={values.dueDate ? values.dueDate.slice(0, 10) : ''}
            onChange={(e) => setField('dueDate', e.target.value)}
          />
        </div>
      </div>

      {labels.length > 0 && (
        <div className="field">
          <label>Labels</label>
          <div className="checkbox-list">
            {labels.map((label) => {
              const active = values.labelIds.includes(label.id);
              return (
                <label
                  key={label.id}
                  className={`checkbox-chip${active ? ' checkbox-chip--active' : ''}`}
                >
                  <input type="checkbox" checked={active} onChange={() => toggleLabel(label.id)} />
                  {label.name}
                </label>
              );
            })}
          </div>
        </div>
      )}

      <div className="row" style={{ justifyContent: 'flex-end' }}>
        {onCancel && (
          <button type="button" className="btn" onClick={onCancel} disabled={submitting}>
            Cancel
          </button>
        )}
        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? 'Saving…' : submitLabel}
        </button>
      </div>
    </form>
  );
}
