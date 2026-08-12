import React from 'react';
import { describeActivity, formatDateTime } from '../utils/format.js';

export default function ActivityFeed({ activities = [], emptyMessage = 'No activity yet.' }) {
  if (activities.length === 0) {
    return <p className="state-message">{emptyMessage}</p>;
  }

  return (
    <ul>
      {activities.map((activity) => (
        <li className="activity-item" key={activity.id}>
          <div>{describeActivity(activity)}</div>
          <div className="activity-item__meta">{formatDateTime(activity.createdAt)}</div>
        </li>
      ))}
    </ul>
  );
}
