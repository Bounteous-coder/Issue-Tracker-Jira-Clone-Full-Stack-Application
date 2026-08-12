import apiClient from './apiClient.js';

export function listComments(issueId, params = {}) {
  return apiClient.get(`/issues/${issueId}/comments`, { params }).then((res) => res.data);
}

export function createComment(issueId, content) {
  return apiClient.post(`/issues/${issueId}/comments`, { content }).then((res) => res.data);
}
