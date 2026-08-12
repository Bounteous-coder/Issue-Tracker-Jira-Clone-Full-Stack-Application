import React from 'react';

export default function LabelChip({ label, onRemove }) {
  if (!label) return null;
  return (
    <span className="label-chip">
      <span className="label-chip__dot" style={{ background: label.color || '#999' }} />
      {label.name}
      {onRemove && (
        <button
          type="button"
          className="btn-ghost"
          style={{ padding: 0, marginLeft: 2, fontSize: 11, lineHeight: 1 }}
          onClick={() => onRemove(label)}
          aria-label={`Remove label ${label.name}`}
        >
          ×
        </button>
      )}
    </span>
  );
}
