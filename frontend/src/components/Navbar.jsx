import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import { initials } from '../utils/format.js';

export default function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();

  if (!isAuthenticated) return null;

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <nav className="navbar">
      <div className="navbar__inner">
        <NavLink to="/dashboard" className="navbar__brand">
          <span className="navbar__brand-mark" />
          ProjectFlow
        </NavLink>
        <div className="navbar__links">
          <NavLink to="/dashboard" className={({ isActive }) => `navbar__link${isActive ? ' active' : ''}`}>
            Dashboard
          </NavLink>
          <NavLink to="/projects" className={({ isActive }) => `navbar__link${isActive ? ' active' : ''}`}>
            Projects
          </NavLink>
        </div>
        <div className="navbar__user">
          <span className="avatar" title={user?.name}>
            {initials(user?.name)}
          </span>
          <span>{user?.name}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={handleLogout}>
            Log out
          </button>
        </div>
      </div>
    </nav>
  );
}
