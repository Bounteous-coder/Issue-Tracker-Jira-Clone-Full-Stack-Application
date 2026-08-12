import React from 'react';
import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="page state-message">
      <h1>404</h1>
      <p>That page doesn't exist.</p>
      <Link to="/dashboard">Back to dashboard</Link>
    </div>
  );
}
