import { Navigate } from "react-router-dom";

/**
 * Allows access only if the user is authenticated with the 'admin' role.
 */
export default function AdminRoute({ children }) {
  const token = localStorage.getItem("access");
  const role = localStorage.getItem("user_role");

  if (!token) return <Navigate to="/login" replace />;
  if (role !== "admin") return <Navigate to="/" replace />;

  return children;
}
