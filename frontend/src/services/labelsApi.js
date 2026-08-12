// NOTE: API_CONTRACT.md does not document a labels endpoint yet, but the Prisma
// schema (backend/prisma/schema.prisma) has a project-scoped Label model and
// Issue.labelIds is part of the issue create/update contract. This module assumes
// the conventional REST shape below, nested under the project like other
// project-scoped resources. If the backend lane lands on a different shape,
// only this file should need to change.
import apiClient from './apiClient.js';

export function listLabels(projectId) {
  return apiClient.get(`/projects/${projectId}/labels`).then((res) => res.data);
}

export function createLabel(projectId, data) {
  return apiClient.post(`/projects/${projectId}/labels`, data).then((res) => res.data);
}
