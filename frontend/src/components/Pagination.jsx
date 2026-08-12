import React from 'react';

export default function Pagination({ page, limit, total, onPageChange }) {
  const totalPages = total != null ? Math.max(1, Math.ceil(total / limit)) : null;
  const hasNext = totalPages != null ? page < totalPages : undefined;
  const hasPrev = page > 1;

  if (totalPages === 1) return null;

  return (
    <div className="pagination">
      <button className="btn btn-sm" disabled={!hasPrev} onClick={() => onPageChange(page - 1)}>
        Previous
      </button>
      <span className="pagination__info">
        Page {page}
        {totalPages != null ? ` of ${totalPages}` : ''}
      </span>
      <button
        className="btn btn-sm"
        disabled={hasNext === false}
        onClick={() => onPageChange(page + 1)}
      >
        Next
      </button>
    </div>
  );
}
