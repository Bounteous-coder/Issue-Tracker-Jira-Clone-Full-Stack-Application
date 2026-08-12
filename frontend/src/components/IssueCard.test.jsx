import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import IssueCard from './IssueCard.jsx';

const baseIssue = {
  id: 'issue-1',
  title: 'Fix login redirect bug',
  status: 'IN_PROGRESS',
  priority: 'HIGH',
  dueDate: '2026-09-01T00:00:00.000Z',
  assignee: { id: 'u1', name: 'Jane Doe' },
  labels: [{ id: 'l1', label: { id: 'l1', name: 'Bug', color: '#ff0000' } }],
};

function renderCard(props = {}) {
  return render(
    <MemoryRouter>
      <IssueCard issue={{ ...baseIssue, ...props }} {...(props.showStatus !== undefined ? { showStatus: props.showStatus } : {})} />
    </MemoryRouter>
  );
}

describe('IssueCard', () => {
  it('renders the issue title', () => {
    renderCard();
    expect(screen.getByText('Fix login redirect bug')).toBeInTheDocument();
  });

  it('renders the priority badge', () => {
    renderCard();
    expect(screen.getByText('High')).toBeInTheDocument();
  });

  it('does not render a status badge by default (showStatus=false)', () => {
    renderCard();
    expect(screen.queryByText('In Progress')).not.toBeInTheDocument();
  });

  it('renders the status badge when showStatus is true', () => {
    render(
      <MemoryRouter>
        <IssueCard issue={baseIssue} showStatus />
      </MemoryRouter>
    );
    expect(screen.getByText('In Progress')).toBeInTheDocument();
  });

  it('links to the issue detail page', () => {
    renderCard();
    expect(screen.getByRole('link')).toHaveAttribute('href', '/issues/issue-1');
  });

  it('shows the assignee initials when assigned', () => {
    renderCard();
    expect(screen.getByTitle('Jane Doe')).toHaveTextContent('JD');
  });

  it('shows "Unassigned" when there is no assignee', () => {
    renderCard({ assignee: null });
    expect(screen.getByTitle('Unassigned')).toBeInTheDocument();
  });
});
