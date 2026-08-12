import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useProjects } from '../hooks/useProjects.js';
import Pagination from '../components/Pagination.jsx';

export default function ProjectList() {
  const [page, setPage] = useState(1);
  const { projects, meta, loading, error, createProject } = useProjects({ page, limit: 12 });
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleCreate(e) {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Project name is required');
      return;
    }
    setSubmitting(true);
    setFormError(null);
    try {
      await createProject({ name: name.trim(), description: description.trim() || undefined });
      setName('');
      setDescription('');
      setShowForm(false);
    } catch (err) {
      setFormError(err.message || 'Failed to create project');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Projects</h1>
          <p className="page-header__meta">Projects you're a member of.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setShowForm((v) => !v)}>
          {showForm ? 'Cancel' : 'New project'}
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleCreate} className="card stack" style={{ marginBottom: 'var(--space-5)' }}>
          {formError && <div className="form-error-banner">{formError}</div>}
          <div className="field">
            <label htmlFor="project-name">Name</label>
            <input id="project-name" type="text" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          </div>
          <div className="field">
            <label htmlFor="project-description">Description</label>
            <textarea
              id="project-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional"
            />
          </div>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Creating…' : 'Create project'}
            </button>
          </div>
        </form>
      )}

      {loading && <p className="state-message">Loading projects…</p>}
      {error && <p className="state-message state-message--error">{error}</p>}

      {!loading && !error && projects.length === 0 && (
        <p className="state-message">No projects yet. Create your first one to get started.</p>
      )}

      <div className="project-grid">
        {projects.map((project) => (
          <Link to={`/projects/${project.id}`} className="project-card" key={project.id}>
            <h3>{project.name}</h3>
            {project.description && <p className="project-card__desc">{project.description}</p>}
          </Link>
        ))}
      </div>

      {meta && <Pagination page={page} limit={meta.limit || 12} total={meta.total} onPageChange={setPage} />}
    </div>
  );
}
