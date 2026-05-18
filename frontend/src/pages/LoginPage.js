import { useState, useEffect } from "react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import api from "../api/client";

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");

  useEffect(() => {
    if (location.state?.registered) {
      setSuccessMsg("Account created successfully. Please sign in.");
    } else if (location.state?.passwordReset) {
      setSuccessMsg("Password updated successfully. Please sign in.");
    }
  }, [location.state]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");

    if (!email || !password) {
      setError("Please enter your email and password.");
      return;
    }

    try {
      setLoading(true);
      const res = await api.post("/auth/login/", { email, password });

      if (res.data.access) {
        // skip_mfa account — tokens issued directly, no OTP step
        localStorage.setItem("access", res.data.access);
        localStorage.setItem("refresh", res.data.refresh);
        localStorage.setItem("auth", "true");
        localStorage.setItem("user_role", res.data.user.role);
        localStorage.setItem("user_email", res.data.user.email);
        navigate("/", { replace: true });
      } else if (res.data.mfa_required) {
        navigate("/verify-otp", { state: { user_id: res.data.user_id, totp: res.data.totp } });
      }
    } catch (err) {
      const msg = err.response?.data?.error || "Invalid email or password.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={pageStyle}>
      <div className="card" style={{ width: 380, maxWidth: "100%" }}>
        <h2 style={{ margin: 0 }}>Sign In</h2>
        <p style={{ marginTop: 6, color: "var(--muted)", fontWeight: 700 }}>
          Sign in to the FilePilot secure portal
        </p>

        {successMsg && (
          <div style={successStyle}>{successMsg}</div>
        )}

        <form onSubmit={handleSubmit} style={{ marginTop: 16 }}>
          <div className="field">
            <label className="label">Email</label>
            <input
              className="input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@techbuild.com"
              autoComplete="email"
            />
          </div>

          <div className="field">
            <label className="label">Password</label>
            <input
              className="input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="current-password"
            />
          </div>

          {error && <div style={errorStyle}>{error}</div>}

          <div style={{ textAlign: "right", marginTop: 6 }}>
            <Link to="/forgot-password" style={{ fontSize: 13, color: "var(--primary)", fontWeight: 800 }}>
              Forgot password?
            </Link>
          </div>

          <button
            type="submit"
            className="btn primary"
            style={{ width: "100%", marginTop: 10 }}
            disabled={loading}
          >
            {loading ? "Signing in..." : "Continue"}
          </button>

          <p style={{ textAlign: "center", marginTop: 14, color: "var(--muted)" }}>
            Don't have an account?{" "}
            <Link to="/register" style={{ color: "var(--primary)", fontWeight: 800 }}>
              Create one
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

const successStyle = {
  marginTop: 10,
  padding: 10,
  borderRadius: 12,
  border: "1px solid rgba(134,239,172,0.3)",
  background: "rgba(134,239,172,0.08)",
  color: "#86efac",
  fontWeight: 800,
};
