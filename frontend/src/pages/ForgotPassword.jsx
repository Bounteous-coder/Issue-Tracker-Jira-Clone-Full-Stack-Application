import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { forgotPassword } from '../services/authApi.js';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState(null);
  const [sentMessage, setSentMessage] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const data = await forgotPassword({ email });
      setSentMessage(data.message);
    } catch (err) {
      setError(err.message || 'Unable to send reset link');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="page page--narrow">
      <div className="card auth-card">
        <div className="auth-card__logo">
          <span className="navbar__brand-mark" />
          ProjectFlow
        </div>
        <h1 style={{ textAlign: 'center' }}>Forgot password</h1>
        <p className="auth-intro">
          Enter the email you signed up with and we&apos;ll send you a link to choose a new password.
        </p>
        <form onSubmit={handleSubmit} className="stack">
          {sentMessage && <div className="form-success-banner">{sentMessage}</div>}
          {error && <div className="form-error-banner">{error}</div>}
          <div className="field">
            <label htmlFor="forgot-email">Email</label>
            <input
              id="forgot-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              autoFocus
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={submitting} style={{ width: '100%' }}>
            {submitting ? 'Sending…' : sentMessage ? 'Send again' : 'Send reset link'}
          </button>
        </form>
      </div>
      <p className="auth-switch">
        Remembered it? <Link to="/login">Back to log in</Link>
      </p>
    </div>
  );
}
