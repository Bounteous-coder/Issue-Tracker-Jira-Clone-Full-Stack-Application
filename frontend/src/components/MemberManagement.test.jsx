import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import MemberManagement from './MemberManagement.jsx';
import * as projectsApi from '../services/projectsApi.js';

vi.mock('../services/projectsApi.js');

const members = [
  { id: 'm1', userId: 'u1', role: 'ADMIN', user: { id: 'u1', name: 'Ada Admin', email: 'ada@example.com' } },
  { id: 'm2', userId: 'u2', role: 'DEVELOPER', user: { id: 'u2', name: 'Dev Dan', email: 'dan@example.com' } },
];

describe('MemberManagement', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the existing members', () => {
    render(<MemberManagement projectId="p1" members={members} myProjectRole="ADMIN" onChanged={() => {}} />);
    expect(screen.getByText('Ada Admin')).toBeInTheDocument();
    expect(screen.getByText('Dev Dan')).toBeInTheDocument();
  });

  it('hides add/remove controls for a DEVELOPER (non-manager) role', () => {
    render(<MemberManagement projectId="p1" members={members} myProjectRole="DEVELOPER" onChanged={() => {}} />);
    expect(screen.queryByLabelText(/user id/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /remove/i })).not.toBeInTheDocument();
  });

  it('shows add/remove controls for a PROJECT_MANAGER role', () => {
    render(<MemberManagement projectId="p1" members={members} myProjectRole="PROJECT_MANAGER" onChanged={() => {}} />);
    expect(screen.getByLabelText(/user id/i)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /remove/i }).length).toBe(members.length);
  });

  it('submits a new member with the entered userId and selected role', async () => {
    projectsApi.addProjectMember.mockResolvedValueOnce({});
    const onChanged = vi.fn();
    render(<MemberManagement projectId="p1" members={members} myProjectRole="ADMIN" onChanged={onChanged} />);

    fireEvent.change(screen.getByLabelText(/user id/i), { target: { value: 'u3' } });
    fireEvent.change(screen.getByLabelText(/role/i), { target: { value: 'PROJECT_MANAGER' } });
    fireEvent.click(screen.getByRole('button', { name: /add member/i }));

    await waitFor(() => {
      expect(projectsApi.addProjectMember).toHaveBeenCalledWith('p1', { userId: 'u3', role: 'PROJECT_MANAGER' });
    });
    expect(onChanged).toHaveBeenCalled();
  });

  it('removes a member and refetches on confirm', async () => {
    projectsApi.removeProjectMember.mockResolvedValueOnce({});
    const onChanged = vi.fn();
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    render(<MemberManagement projectId="p1" members={members} myProjectRole="ADMIN" onChanged={onChanged} />);
    fireEvent.click(screen.getAllByRole('button', { name: /remove/i })[1]);

    await waitFor(() => {
      expect(projectsApi.removeProjectMember).toHaveBeenCalledWith('p1', 'u2');
    });
    expect(onChanged).toHaveBeenCalled();
  });

  it('surfaces the backend error message (e.g. last-admin 409) without crashing', async () => {
    projectsApi.removeProjectMember.mockRejectedValueOnce({
      message: 'Cannot remove the last ADMIN from a project',
    });
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    render(<MemberManagement projectId="p1" members={members} myProjectRole="ADMIN" onChanged={() => {}} />);
    fireEvent.click(screen.getAllByRole('button', { name: /remove/i })[0]);

    expect(await screen.findByText('Cannot remove the last ADMIN from a project')).toBeInTheDocument();
  });
});
