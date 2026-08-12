import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import * as projectsApi from '../services/projectsApi.js';
import * as issuesApi from '../services/issuesApi.js';
import * as labelsApi from '../services/labelsApi.js';
import { useIssues } from '../hooks/useIssues.js';
import { useAuth } from '../hooks/useAuth.js';
import FilterBar from '../components/FilterBar.jsx';
import IssueCard from '../components/IssueCard.jsx';
import IssueForm from '../components/IssueForm.jsx';
import MemberManagement from '../components/MemberManagement.jsx';
import Pagination from '../components/Pagination.jsx';
import RoleGate from '../components/RoleGate.jsx';
import { ISSUE_STATUSES, STATUS_LABELS, PROJECT_MANAGE_ROLES } from '../utils/constants.js';

export default function ProjectDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [project, setProject] = useState(null);
  const [projectLoading, setProjectLoading] = useState(true);
  const [projectError, setProjectError] = useState(null);
  const [labels, setLabels] = useState([]);
  const [showNewIssue, setShowNewIssue] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const { issues, meta, loading, error, filters, updateFilters, resetFilters, refetch } = useIssues(id, {
    limit: 100,
  });

  const loadProject = useCallback(() => {
    setProjectLoading(true);
    setProjectError(null);
    return projectsApi
      .getProject(id)
      .then(setProject)
      .catch((err) => setProjectError(err.message))
      .finally(() => setProjectLoading(false));
  }, [id]);

  useEffect(() => {
    loadProject();
  }, [loadProject]);

  useEffect(() => {
    labelsApi
      .listLabels(id)
      .then((data) => setLabels(Array.isArray(data) ? data : data.labels || data.data || []))
      .catch(() => setLabels([]));
  }, [id]);

  const members = project?.members || [];
  const myMembership = useMemo(
    () => members.find((m) => (m.user?.id || m.userId) === user?.id),
    [members, user]
  );
  const myProjectRole = myMembership?.role || null;

  const columns = useMemo(() => {
    const grouped = {};
    ISSUE_STATUSES.forEach((status) => {
      grouped[status] = [];
    });
    issues.forEach((issue) => {
      if (grouped[issue.status]) {
        grouped[issue.status].push(issue);
      } else {
        grouped.TODO.push(issue);
      }
    });
    return grouped;
  }, [issues]);

  async function handleCreateIssue(payload) {
    await issuesApi.createIssue(id, payload);
    setShowNewIssue(false);
    refetch();
  }

  async function handleDeleteProject() {
    if (!window.confirm(`Delete project "${project.name}"? This cannot be undone.`)) return;
    setDeleting(true);
    try {
      await projectsApi.deleteProject(id);
      navigate('/projects', { replace: true });
    } catch (err) {
      window.alert(err.message || 'Failed to delete project');
      setDeleting(false);
    }
  }

  if (projectLoading) {
    return (
      <div className="page">
        <p className="state-message">Loading project…</p>
      </div>
    );
  }

  if (projectError || !project) {
    return (
      <div className="page">
        <p className="state-message state-message--error">{projectError || 'Project not found.'}</p>
        <Link to="/projects">Back to projects</Link>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>{project.name}</h1>
          {project.description && <p className="page-header__meta">{project.description}</p>}
        </div>
        <div className="row">
          <RoleGate role={myProjectRole} allow={PROJECT_MANAGE_ROLES}>
            <button type="button" className="btn btn-danger" onClick={handleDeleteProject} disabled={deleting}>
              {deleting ? 'Deleting…' : 'Delete project'}
            </button>
          </RoleGate>
          <button type="button" className="btn btn-primary" onClick={() => setShowNewIssue(true)}>
            New issue
          </button>
        </div>
      </div>

      <div style={{ marginBottom: 'var(--space-5)' }}>
        <MemberManagement
          projectId={id}
          members={members}
          myProjectRole={myProjectRole}
          onChanged={loadProject}
        />
      </div>

      <FilterBar filters={filters} onChange={updateFilters} onReset={resetFilters} members={members} labels={labels} />

      {loading && <p className="state-message">Loading issues…</p>}
      {error && <p className="state-message state-message--error">{error}</p>}

      {!loading && !error && (
        <div className="board">
          {ISSUE_STATUSES.map((status) => (
            <div className="board-column" key={status}>
              <div className="board-column__header">
                <span>{STATUS_LABELS[status]}</span>
                <span className="board-column__count">{columns[status].length}</span>
              </div>
              <div className="board-column__list">
                {columns[status].map((issue) => (
                  <IssueCard key={issue.id} issue={issue} />
                ))}
                {columns[status].length === 0 && (
                  <p className="state-message" style={{ padding: 'var(--space-3)' }}>
                    No issues
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {meta && (
        <Pagination
          page={filters.page}
          limit={filters.limit}
          total={meta.total}
          onPageChange={(page) => updateFilters({ page })}
        />
      )}

      {showNewIssue && (
        <div className="modal-backdrop" onClick={() => setShowNewIssue(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal__header">
              <h2 style={{ margin: 0 }}>New issue</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowNewIssue(false)}>
                ×
              </button>
            </div>
            <IssueForm
              members={members}
              labels={labels}
              onSubmit={handleCreateIssue}
              onCancel={() => setShowNewIssue(false)}
              submitLabel="Create issue"
            />
          </div>
        </div>
      )}
    </div>
  );
}
