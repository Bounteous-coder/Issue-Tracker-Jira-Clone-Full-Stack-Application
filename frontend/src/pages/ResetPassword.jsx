import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { resetPassword } from '../services/authApi.js';

export default function ResetPassword() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState(
    token ? null : 'This reset link is missing its token. Request a new one.'
  );
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    setSubmitting(true);
    try {
      const data = await resetPassword({ token, password });
      navigate('/login', { replace: true, state: { notice: data.message } });
    } catch (err) {
      setError(err.message || 'Unable to reset password');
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
        <h1 style={{ textAlign: 'center' }}>Choose a new password</h1>
        <form onSubmit={handleSubmit} className="stack">
          {error && <div className="form-error-banner">{error}</div>}
          <div className="field">
            <label htmlFor="reset-password">New password</label>
            <input
              id="reset-password"
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              disabled={!token}
              autoFocus
            />
            <div className="field-hint">At least 8 characters.</div>
          </div>
          <div className="field">
            <label htmlFor="reset-password-confirm">Confirm new password</label>
            <input
              id="reset-password-confirm"
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              disabled={!token}
            />
          </div>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={submitting || !token}
            style={{ width: '100%' }}
          >
            {submitting ? 'Saving…' : 'Reset password'}
          </button>
        </form>
      </div>
      <p className="auth-switch">
        Link expired? <Link to="/forgot-password">Request a new one</Link>
      </p>
    </div>
  );
}
