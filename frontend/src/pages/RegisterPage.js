import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import api from "../api/client";

export default function RegisterPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    first_name: "",
    last_name: "",
    email: "",
    password: "",
    confirm_password: "",
    role: "engineer",
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!form.email || !form.password) {
      setError("Email and password are required.");
      return;
    }
    if (form.password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (form.password !== form.confirm_password) {
      setError("Passwords do not match.");
      return;
    }

    try {
      setLoading(true);
      await api.post("/auth/register/", {
        first_name: form.first_name,
        last_name: form.last_name,
        email: form.email,
        password: form.password,
        role: form.role,
      });
      navigate("/login", { state: { registered: true } });
    } catch (err) {
      setError(err.response?.data?.error || "Registration failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={pageStyle}>
      <div className="card" style={{ width: 420, maxWidth: "100%" }}>
        <h2 style={{ margin: 0 }}>Create Account</h2>
        <p style={{ marginTop: 6, color: "var(--muted)", fontWeight: 700 }}>
          Join the FilePilot secure document portal
        </p>

        <form onSubmit={handleSubmit} style={{ marginTop: 16 }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div className="field" style={{ margin: 0 }}>
              <label className="label">First Name</label>
              <input className="input" value={form.first_name} onChange={set("first_name")} placeholder="John" />
            </div>
            <div className="field" style={{ margin: 0 }}>
              <label className="label">Last Name</label>
              <input className="input" value={form.last_name} onChange={set("last_name")} placeholder="Smith" />
            </div>
          </div>

          <div className="field">
            <label className="label">Email *</label>
            <input
              className="input"
              type="email"
              value={form.email}
              onChange={set("email")}
              placeholder="you@techbuild.com"
              autoComplete="email"
            />
          </div>

          <div className="field">
            <label className="label">Password *</label>
            <input
              className="input"
              type="password"
              value={form.password}
              onChange={set("password")}
              placeholder="Min. 8 characters"
              autoComplete="new-password"
            />
          </div>

          <div className="field">
            <label className="label">Confirm Password *</label>
            <input
              className="input"
              type="password"
              value={form.confirm_password}
              onChange={set("confirm_password")}
              placeholder="Repeat password"
              autoComplete="new-password"
            />
          </div>

          <div className="field">
            <label className="label">Role *</label>
            <select className="input" value={form.role} onChange={set("role")}>
              <option value="engineer">Engineer</option>
              <option value="manager">Manager</option>
            </select>
          </div>

          {error && (
            <div style={errorStyle}>{error}</div>
          )}

          <button
            type="submit"
            className="btn primary"
            style={{ width: "100%", marginTop: 14 }}
            disabled={loading}
          >
            {loading ? "Creating account..." : "Create Account"}
          </button>

          <p style={{ textAlign: "center", marginTop: 14, color: "var(--muted)" }}>
            Already have an account?{" "}
            <Link to="/login" style={{ color: "var(--primary)", fontWeight: 800 }}>
              Sign in
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}

const pageStyle = {
  minHeight: "100vh",
  display: "grid",
  placeItems: "center",
  background: "var(--bg)",
  padding: 16,
};

const errorStyle = {
  marginTop: 10,
  padding: 10,
  borderRadius: 12,
  border: "1px solid var(--border)",
  background: "var(--panel-2)",
  color: "#ffb4b4",
  fontWeight: 800,
};
