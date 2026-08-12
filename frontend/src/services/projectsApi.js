import apiClient from './apiClient.js';

export function listProjects(params = {}) {
  return apiClient.get('/projects', { params }).then((res) => res.data);
}

export function createProject(data) {
  return apiClient.post('/projects', data).then((res) => res.data);
}

export function getProject(id) {
  return apiClient.get(`/projects/${id}`).then((res) => res.data);
}

export function updateProject(id, data) {
  return apiClient.patch(`/projects/${id}`, data).then((res) => res.data);
}

export function deleteProject(id) {
  return apiClient.delete(`/projects/${id}`).then((res) => res.data);
}

export function addProjectMember(id, data) {
  return apiClient.post(`/projects/${id}/members`, data).then((res) => res.data);
}

export function removeProjectMember(id, userId) {
  return apiClient.delete(`/projects/${id}/members/${userId}`).then((res) => res.data);
}
