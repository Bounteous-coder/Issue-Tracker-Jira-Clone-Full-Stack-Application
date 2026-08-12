// Conditionally renders children based on role. This is UX sugar only — the
// backend is the real authorization boundary (see API_CONTRACT.md), so hiding
// a button here does not by itself protect anything.
export default function RoleGate({ role, allow, children, fallback = null }) {
  if (!role || !allow || !allow.includes(role)) {
    return fallback;
  }
  return children;
}
