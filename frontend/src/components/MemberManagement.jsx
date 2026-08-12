import React, { useState } from 'react';
import * as projectsApi from '../services/projectsApi.js';
import RoleGate from './RoleGate.jsx';
import { ROLES, PROJECT_MANAGE_ROLES } from '../utils/constants.js';

// Lets ADMIN/PROJECT_MANAGER project members add/remove other members.
// `myProjectRole` gates the controls via RoleGate (UX sugar only — the
// backend is the real authorization boundary, see RoleGate.jsx).
export default function MemberManagement({ projectId, members = [], myProjectRole, onChanged }) {
  const [userId, setUserId] = useState('');
  const [role, setRole] = useState('DEVELOPER');
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState(null);
  const [removingId, setRemovingId] = useState(null);
  const [removeError, setRemoveError] = useState(null);

  async function handleAdd(e) {
    e.preventDefault();
    if (!userId.trim()) {
      setAddError('User ID is required');
      return;
    }
    setAdding(true);
    setAddError(null);
    try {
      await projectsApi.addProjectMember(projectId, { userId: userId.trim(), role });
      setUserId('');
      setRole('DEVELOPER');
      onChanged();
    } catch (err) {
      setAddError(err.message || 'Failed to add member');
    } finally {
      setAdding(false);
    }
  }

  async function handleRemove(memberUserId) {
    if (!window.confirm('Remove this member from the project?')) return;
    setRemovingId(memberUserId);
    setRemoveError(null);
    try {
      await projectsApi.removeProjectMember(projectId, memberUserId);
      onChanged();
    } catch (err) {
      // Surfaces the backend's 409 "cannot remove the last ADMIN" message as-is.
      setRemoveError(err.message || 'Failed to remove member');
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <div className="card member-management">
      <h2 style={{ marginTop: 0 }}>Members</h2>

      {removeError && <div className="form-error-banner">{removeError}</div>}

      {members.length === 0 ? (
        <p className="state-message">No members yet.</p>
      ) : (
        <div className="stack">
          {members.map((m) => {
            const mUserId = m.user?.id || m.userId;
            const mName = m.user?.name || m.name || mUserId;
            return (
              <div className="key-value" key={m.id || mUserId}>
                <div>
                  <strong>{mName}</strong>
                  {m.user?.email && (
                    <span className="field-hint" style={{ marginLeft: 'var(--space-2)' }}>
                      {m.user.email}
                    </span>
                  )}
                </div>
                <div className="row">
                  <span className="key-value__label" style={{ textTransform: 'none' }}>
                    {m.role}
                  </span>
                  <RoleGate role={myProjectRole} allow={PROJECT_MANAGE_ROLES}>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => handleRemove(mUserId)}
                      disabled={removingId === mUserId}
                    >
                      {removingId === mUserId ? 'Removing…' : 'Remove'}
                    </button>
                  </RoleGate>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <RoleGate role={myProjectRole} allow={PROJECT_MANAGE_ROLES}>
        <form onSubmit={handleAdd} className="stack" style={{ marginTop: 'var(--space-4)' }}>
          <h3 style={{ margin: 0 }}>Add member</h3>
          {addError && <div className="form-error-banner">{addError}</div>}
          <div className="form-grid">
            <div className="field">
              <label htmlFor="member-user-id">User ID</label>
              <input
                id="member-user-id"
                type="text"
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
                placeholder="Paste the user's ID"
              />
              {/* There's no "search users" endpoint in API_CONTRACT.md yet, so this is a
                  raw ID field — a real product would back it with a user search/autocomplete. */}
              <p className="field-hint">Enter the exact user ID (no user lookup endpoint exists yet).</p>
            </div>
            <div className="field">
              <label htmlFor="member-role">Role</label>
              <select id="member-role" value={role} onChange={(e) => setRole(e.target.value)}>
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button type="submit" className="btn btn-primary" disabled={adding}>
              {adding ? 'Adding…' : 'Add member'}
            </button>
          </div>
        </form>
      </RoleGate>
    </div>
  );
}
