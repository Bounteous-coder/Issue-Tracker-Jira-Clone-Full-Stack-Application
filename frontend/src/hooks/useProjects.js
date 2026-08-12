import { useCallback, useEffect, useState } from 'react';
import * as projectsApi from '../services/projectsApi.js';

export function useProjects({ page = 1, limit = 20 } = {}) {
  const [projects, setProjects] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const refetch = useCallback(() => {
    setLoading(true);
    setError(null);
    return projectsApi
      .listProjects({ page, limit })
      .then((data) => {
        const list = Array.isArray(data) ? data : data.projects || data.data || [];
        setProjects(list);
        setMeta(Array.isArray(data) ? null : data.meta || null);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [page, limit]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const createProject = useCallback(
    async (payload) => {
      const created = await projectsApi.createProject(payload);
      await refetch();
      return created;
    },
    [refetch]
  );

  return { projects, meta, loading, error, refetch, createProject };
}
