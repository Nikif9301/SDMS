import { Link, useLocation, useNavigate } from "react-router-dom";

export default function Navbar() {
  const location = useLocation();
  const navigate = useNavigate();
  const role = localStorage.getItem("user_role") || "";
  const email = localStorage.getItem("user_email") || "";
  const initial = email.charAt(0).toUpperCase() || "U";

  const avatarColor = role === "admin" ? "#f472b6" : role === "manager" ? "#a78bfa" : "#2563eb";

  const linkStyle = (path) => ({
    padding: "8px 12px",
    borderRadius: 10,
    textDecoration: "none",
    color: location.pathname === path ? "white" : "#dbeafe",
    background: location.pathname === path ? "#2563eb" : "transparent",
    fontWeight: 600,
  });

  const handleLogout = () => {
    localStorage.clear();
    navigate("/login");
  };

  return (
    <div
      style={{
        height: 64,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "0 16px",
        background: "#0f172a",
        color: "white",
        borderBottom: "1px solid rgba(255,255,255,0.08)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <div style={{ fontWeight: 900, letterSpacing: 0.5 }}>FilePilot</div>
        <Link to="/" style={linkStyle("/")}>Dashboard</Link>
        <Link to="/documents" style={linkStyle("/documents")}>Documents</Link>
        {(role === "manager" || role === "admin") && (
          <Link to="/reports" style={linkStyle("/reports")}>Reports</Link>
        )}
        {role === "admin" && (
          <Link to="/admin" style={{
            ...linkStyle("/admin"),
            color: location.pathname === "/admin" ? "white" : "#f9a8d4",
            background: location.pathname === "/admin" ? "#be185d" : "transparent",
          }}>
            Admin
          </Link>
        )}
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <div style={{ textAlign: "right", marginRight: 4 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "#dbeafe" }}>{email}</div>
          <div style={{ fontSize: 11, fontWeight: 800, color: avatarColor, textTransform: "uppercase" }}>{role}</div>
        </div>
        <div
          style={{
            width: 34, height: 34, borderRadius: "50%",
            background: avatarColor,
            display: "grid", placeItems: "center",
            fontWeight: 800, cursor: "pointer",
          }}
          title="Logout"
          onClick={handleLogout}
        >
          {initial}
        </div>
      </div>
    </div>
  );
}
