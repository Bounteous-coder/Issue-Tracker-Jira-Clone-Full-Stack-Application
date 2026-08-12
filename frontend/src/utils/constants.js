export const ROLES = ['ADMIN', 'PROJECT_MANAGER', 'DEVELOPER'];

export const ISSUE_STATUSES = ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE'];

export const ISSUE_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

export const STATUS_LABELS = {
  TODO: 'To Do',
  IN_PROGRESS: 'In Progress',
  IN_REVIEW: 'In Review',
  DONE: 'Done',
};

export const PRIORITY_LABELS = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  CRITICAL: 'Critical',
};

// Roles allowed to manage a project (edit/delete/members) per API_CONTRACT.md
export const PROJECT_MANAGE_ROLES = ['ADMIN', 'PROJECT_MANAGER'];
