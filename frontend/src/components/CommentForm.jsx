import React, { useState } from 'react';

export default function CommentForm({ onSubmit }) {
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!content.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit(content.trim());
      setContent('');
    } catch (err) {
      setError(err.message || 'Failed to post comment');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="field" style={{ marginTop: 'var(--space-3)' }}>
      {error && <div className="form-error-banner">{error}</div>}
      <label htmlFor="comment-content">Add a comment</label>
      <textarea
        id="comment-content"
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder="Write a comment…"
      />
      <div className="row" style={{ justifyContent: 'flex-end', marginTop: 'var(--space-2)' }}>
        <button type="submit" className="btn btn-primary btn-sm" disabled={submitting || !content.trim()}>
          {submitting ? 'Posting…' : 'Comment'}
        </button>
      </div>
    </form>
  );
}
