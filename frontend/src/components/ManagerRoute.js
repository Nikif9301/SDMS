import { Navigate } from "react-router-dom";

/**
 * Allows access only if:
 *  1. The user is authenticated (has a token)
 *  2. The stored role is 'manager'
 *
 * Engineers who try to access a manager-only route are sent to the dashboard.
 */
export default function ManagerRoute({ children }) {
  const token = localStorage.getItem("access");
  const role = localStorage.getItem("user_role");

  if (!token) return <Navigate to="/login" replace />;
  if (role !== "manager" && role !== "admin") return <Navigate to="/" replace />;

  return children;
}
