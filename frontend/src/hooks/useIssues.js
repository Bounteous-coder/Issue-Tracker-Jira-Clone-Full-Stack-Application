import { useCallback, useEffect, useState } from 'react';
import * as issuesApi from '../services/issuesApi.js';

const DEFAULT_FILTERS = {
  search: '',
  status: '',
  priority: '',
  assigneeId: '',
  labelId: '',
  sortBy: 'createdAt',
  sortDir: 'desc',
  page: 1,
  limit: 25,
};

// Strips empty-string filters so we don't send e.g. ?status= to the API.
function toParams(filters) {
  const params = {};
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== '' && value !== null && value !== undefined) {
      params[key] = value;
    }
  });
  return params;
}

export function useIssues(projectId, initialFilters = {}) {
  const [filters, setFilters] = useState({ ...DEFAULT_FILTERS, ...initialFilters });
  const [issues, setIssues] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const refetch = useCallback(() => {
    if (!projectId) return Promise.resolve();
    setLoading(true);
    setError(null);
    return issuesApi
      .listIssues(projectId, toParams(filters))
      .then((data) => {
        const list = Array.isArray(data) ? data : data.issues || data.data || [];
        setIssues(list);
        setMeta(Array.isArray(data) ? null : data.meta || null);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [projectId, filters]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const updateFilters = useCallback((patch) => {
    setFilters((prev) => ({
      ...prev,
      ...patch,
      // any filter change other than page should reset pagination
      page: Object.prototype.hasOwnProperty.call(patch, 'page') ? patch.page : 1,
    }));
  }, []);

  const resetFilters = useCallback(() => {
    setFilters({ ...DEFAULT_FILTERS, ...initialFilters });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { issues, meta, loading, error, filters, updateFilters, resetFilters, refetch };
}
