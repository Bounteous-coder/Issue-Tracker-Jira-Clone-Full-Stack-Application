import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import * as issuesApi from '../services/issuesApi.js';
import * as commentsApi from '../services/commentsApi.js';
import * as projectsApi from '../services/projectsApi.js';
import * as labelsApi from '../services/labelsApi.js';
import { useAuth } from '../hooks/useAuth.js';
import StatusBadge from '../components/StatusBadge.jsx';
import PriorityBadge from '../components/PriorityBadge.jsx';
import LabelChip from '../components/LabelChip.jsx';
import IssueForm from '../components/IssueForm.jsx';
import CommentList from '../components/CommentList.jsx';
import CommentForm from '../components/CommentForm.jsx';
import ActivityFeed from '../components/ActivityFeed.jsx';
import { initials, formatDate, formatDateTime } from '../utils/format.js';
import { PROJECT_MANAGE_ROLES } from '../utils/constants.js';

export default function IssueDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [issue, setIssue] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [comments, setComments] = useState([]);
  const [activities, setActivities] = useState([]);
  const [activeTab, setActiveTab] = useState('comments');

  const [members, setMembers] = useState([]);
  const [labels, setLabels] = useState([]);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadIssue = useCallback(() => {
    setLoading(true);
    setError(null);
    return issuesApi
      .getIssue(id)
      .then((data) => {
        setIssue(data);
        setComments(data.comments || []);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    loadIssue();
  }, [loadIssue]);

  useEffect(() => {
    commentsApi
      .listComments(id)
      .then((data) => setComments(Array.isArray(data) ? data : data.comments || data.data || []))
      .catch(() => {
        /* fall back to comments embedded in the issue payload */
      });
    issuesApi
      .getIssueActivity(id)
      .then((data) => setActivities(Array.isArray(data) ? data : data.activities || data.data || []))
      .catch(() => setActivities([]));
  }, [id]);

  useEffect(() => {
    if (!issue?.projectId) return;
    projectsApi
      .getProject(issue.projectId)
      .then((project) => setMembers(project.members || []))
      .catch(() => setMembers([]));
    labelsApi
      .listLabels(issue.projectId)
      .then((data) => setLabels(Array.isArray(data) ? data : data.labels || data.data || []))
      .catch(() => setLabels([]));
  }, [issue?.projectId]);

  const myMembership = useMemo(
    () => members.find((m) => (m.user?.id || m.userId) === user?.id),
    [members, user]
  );
  const myProjectRole = myMembership?.role || null;
  const canDelete = issue && (PROJECT_MANAGE_ROLES.includes(myProjectRole) || issue.reporter?.id === user?.id);

  async function handleUpdate(payload) {
    const updated = await issuesApi.updateIssue(id, payload);
    setIssue((prev) => ({ ...prev, ...updated }));
    setEditing(false);
    issuesApi
      .getIssueActivity(id)
      .then((data) => setActivities(Array.isArray(data) ? data : data.activities || data.data || []))
      .catch(() => {});
  }

  async function handleAddComment(content) {
    const comment = await commentsApi.createComment(id, content);
    setComments((prev) => [...prev, comment]);
  }

  async function handleDelete() {
    if (!window.confirm('Delete this issue? This cannot be undone.')) return;
    setDeleting(true);
    try {
      await issuesApi.deleteIssue(id);
      navigate(`/projects/${issue.projectId}`, { replace: true });
    } catch (err) {
      window.alert(err.message || 'Failed to delete issue');
      setDeleting(false);
    }
  }

  if (loading) {
    return (
      <div className="page">
        <p className="state-message">Loading issue…</p>
      </div>
    );
  }

  if (error || !issue) {
    return (
      <div className="page">
        <p className="state-message state-message--error">{error || 'Issue not found.'}</p>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <Link to={`/projects/${issue.projectId}`} className="page-header__meta">
            ← Back to project
          </Link>
          <h1 style={{ marginTop: 'var(--space-2)' }}>{issue.title}</h1>
        </div>
        <div className="row">
          <button type="button" className="btn" onClick={() => setEditing((v) => !v)}>
            {editing ? 'Cancel edit' : 'Edit'}
          </button>
          {canDelete && (
            <button type="button" className="btn btn-danger" onClick={handleDelete} disabled={deleting}>
              {deleting ? 'Deleting…' : 'Delete'}
            </button>
          )}
        </div>
      </div>

      {editing ? (
        <div className="card" style={{ marginBottom: 'var(--space-5)' }}>
          <IssueForm
            initialValues={{
              title: issue.title,
              description: issue.description || '',
              status: issue.status,
              priority: issue.priority,
              assigneeId: issue.assignee?.id || issue.assigneeId || '',
              dueDate: issue.dueDate || '',
              labelIds: (issue.labels || []).map((l) => l.label?.id || l.id),
            }}
            members={members}
            labels={labels}
            onSubmit={handleUpdate}
            onCancel={() => setEditing(false)}
            submitLabel="Save changes"
            showStatus
          />
        </div>
      ) : (
        <div className="issue-detail">
          <div>
            <div className="card" style={{ marginBottom: 'var(--space-4)' }}>
              <h3>Description</h3>
              <p style={{ whiteSpace: 'pre-wrap' }}>{issue.description || 'No description provided.'}</p>
            </div>

            <div className="card">
              <div className="tabs">
                <button
                  type="button"
                  className={`tabs__tab${activeTab === 'comments' ? ' active' : ''}`}
                  onClick={() => setActiveTab('comments')}
                >
                  Comments ({comments.length})
                </button>
                <button
                  type="button"
                  className={`tabs__tab${activeTab === 'activity' ? ' active' : ''}`}
                  onClick={() => setActiveTab('activity')}
                >
                  Activity
                </button>
              </div>

              {activeTab === 'comments' ? (
                <>
                  <CommentList comments={comments} />
                  <CommentForm onSubmit={handleAddComment} />
                </>
              ) : (
                <ActivityFeed activities={activities} />
              )}
            </div>
          </div>

          <aside>
            <div className="card">
              <div className="issue-detail__sidebar-section">
                <div className="key-value">
                  <span className="key-value__label">Status</span>
                  <StatusBadge status={issue.status} />
                </div>
                <div className="key-value">
                  <span className="key-value__label">Priority</span>
                  <PriorityBadge priority={issue.priority} />
                </div>
                <div className="key-value">
                  <span className="key-value__label">Assignee</span>
                  {issue.assignee ? (
                    <span className="row" style={{ gap: 'var(--space-2)' }}>
                      <span className="avatar">{initials(issue.assignee.name)}</span>
                      {issue.assignee.name}
                    </span>
                  ) : (
                    <span>Unassigned</span>
                  )}
                </div>
                <div className="key-value">
                  <span className="key-value__label">Reporter</span>
                  <span>{issue.reporter?.name || '—'}</span>
                </div>
                <div className="key-value">
                  <span className="key-value__label">Due date</span>
                  <span>{formatDate(issue.dueDate)}</span>
                </div>
                <div className="key-value">
                  <span className="key-value__label">Created</span>
                  <span>{formatDateTime(issue.createdAt)}</span>
                </div>
                <div className="key-value">
                  <span className="key-value__label">Updated</span>
                  <span>{formatDateTime(issue.updatedAt)}</span>
                </div>
              </div>

              {(issue.labels || []).length > 0 && (
                <div className="issue-detail__sidebar-section">
                  <div className="key-value__label" style={{ marginBottom: 'var(--space-2)' }}>
                    Labels
                  </div>
                  <div className="checkbox-list">
                    {(issue.labels || []).map((l) => (
                      <LabelChip key={l.id || l.label?.id} label={l.label || l} />
                    ))}
                  </div>
                </div>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
