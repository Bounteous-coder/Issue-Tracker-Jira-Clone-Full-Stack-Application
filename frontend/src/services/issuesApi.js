import apiClient from './apiClient.js';

export function listIssues(projectId, params = {}) {
  return apiClient.get(`/projects/${projectId}/issues`, { params }).then((res) => res.data);
}

export function createIssue(projectId, data) {
  return apiClient.post(`/projects/${projectId}/issues`, data).then((res) => res.data);
}

export function getIssue(id) {
  return apiClient.get(`/issues/${id}`).then((res) => res.data);
}

export function updateIssue(id, data) {
  return apiClient.patch(`/issues/${id}`, data).then((res) => res.data);
}

export function deleteIssue(id) {
  return apiClient.delete(`/issues/${id}`).then((res) => res.data);
}

export function getIssueActivity(id, params = {}) {
  return apiClient.get(`/issues/${id}/activity`, { params }).then((res) => res.data);
}
