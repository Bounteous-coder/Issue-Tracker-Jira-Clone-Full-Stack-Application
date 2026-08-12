import React from 'react';
import { initials, formatDateTime } from '../utils/format.js';

export default function CommentList({ comments = [] }) {
  if (comments.length === 0) {
    return <p className="state-message">No comments yet.</p>;
  }

  return (
    <div className="stack" style={{ gap: 0 }}>
      {comments.map((comment) => (
        <div className="comment" key={comment.id}>
          <span className="avatar" title={comment.author?.name}>
            {initials(comment.author?.name)}
          </span>
          <div className="comment__body">
            <div className="comment__header">
              <span className="comment__author">{comment.author?.name || 'Unknown'}</span>
              <span className="comment__time">{formatDateTime(comment.createdAt)}</span>
            </div>
            <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{comment.content}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
