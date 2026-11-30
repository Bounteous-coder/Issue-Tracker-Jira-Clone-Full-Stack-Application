import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import ResetPassword from './ResetPassword.jsx';
import * as authApi from '../services/authApi.js';

vi.mock('../services/authApi.js');

function LoginStub() {
  const location = useLocation();
  return <div>Login Page: {location.state?.notice}</div>;
}

function renderAt(url) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/login" element={<LoginStub />} />
      </Routes>
    </MemoryRouter>
  );
}

function fillPasswords(password, confirm) {
  fireEvent.change(screen.getByLabelText(/^new password/i), { target: { value: password } });
  fireEvent.change(screen.getByLabelText(/confirm new password/i), { target: { value: confirm } });
  fireEvent.click(screen.getByRole('button', { name: /reset password/i }));
}

describe('ResetPassword', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('disables the form and explains when the link has no token', () => {
    renderAt('/reset-password');
    expect(screen.getByText(/missing its token/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /reset password/i })).toBeDisabled();
  });

  it('blocks submission when the passwords do not match', async () => {
    renderAt('/reset-password?token=abc123');
    fillPasswords('NewPassword1!', 'Different1!');

    expect(await screen.findByText('Passwords do not match')).toBeInTheDocument();
    expect(authApi.resetPassword).not.toHaveBeenCalled();
  });

  it('sends the token and new password, then returns to login with a notice', async () => {
    authApi.resetPassword.mockResolvedValueOnce({ message: 'Your password has been reset.' });
    renderAt('/reset-password?token=abc123');
    fillPasswords('NewPassword1!', 'NewPassword1!');

    await waitFor(() => {
      expect(authApi.resetPassword).toHaveBeenCalledWith({ token: 'abc123', password: 'NewPassword1!' });
    });
    expect(await screen.findByText(/Login Page: Your password has been reset\./)).toBeInTheDocument();
  });

  it('shows the server error for an expired link', async () => {
    authApi.resetPassword.mockRejectedValueOnce({ message: 'This reset link is invalid or has expired' });
    renderAt('/reset-password?token=old');
    fillPasswords('NewPassword1!', 'NewPassword1!');

    expect(await screen.findByText('This reset link is invalid or has expired')).toBeInTheDocument();
  });
});
