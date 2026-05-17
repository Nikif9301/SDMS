import { useState, useEffect } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import api from "../api/client";

export default function ResetPasswordPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  // Show an error immediately if there's no token in the URL
  useEffect(() => {
    if (!token) setError("Invalid reset link. Please request a new one.");
  }, [token]);

  const strength = passwordStrength(password);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }

    try {
      setLoading(true);
      await api.post("/auth/reset-password/", { token, password });
      setDone(true);
      setTimeout(() => navigate("/login", { state: { passwordReset: true } }), 3000);
    } catch (err) {
      setError(err.response?.data?.error || "Reset failed. Please request a new link.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={pageStyle}>
      <div className="card" style={{ width: 400, maxWidth: "100%" }}>
        <h2 style={{ margin: 0 }}>Set New Password</h2>
        <p style={{ marginTop: 6, color: "var(--muted)", fontWeight: 700 }}>
          Choose a strong password for your account.
        </p>

        {done ? (
          <div style={{ marginTop: 20 }}>
            <div style={successStyle}>
              ✓ Password updated successfully! Redirecting to sign in…
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ marginTop: 16 }}>
            <div className="field">
              <label className="label">New Password</label>
              <input
                className="input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min. 8 characters"
                autoFocus
                autoComplete="new-password"
              />
              {/* Strength bar */}
              {password.length > 0 && (
                <div style={{ marginTop: 8 }}>
                  <div style={{ display: "flex", gap: 4 }}>
                    {[1, 2, 3, 4].map((level) => (
                      <div
                        key={level}
                        style={{
                          flex: 1,
                          height: 4,
                          borderRadius: 4,
                          background: strength.score >= level ? strength.color : "var(--border)",
                          transition: "background 0.2s",
                        }}
                      />
                    ))}
                  </div>
                  <div style={{ fontSize: 11, color: strength.color, fontWeight: 800, marginTop: 4 }}>
                    {strength.label}
                  </div>
                </div>
              )}
            </div>

            <div className="field">
              <label className="label">Confirm Password</label>
              <input
                className="input"
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="Repeat new password"
                autoComplete="new-password"
              />
              {confirm.length > 0 && password !== confirm && (
                <div style={{ fontSize: 12, color: "#ff8f8f", fontWeight: 800, marginTop: 4 }}>
                  Passwords do not match.
                </div>
              )}
            </div>

            {error && <div style={errorStyle}>{error}</div>}

            <button
              type="submit"
              className="btn primary"
              style={{ width: "100%", marginTop: 14 }}
              disabled={loading || !token}
            >
              {loading ? "Updating..." : "Set New Password"}
            </button>

            <p style={{ textAlign: "center", marginTop: 14, color: "var(--muted)", fontSize: 13 }}>
              <Link to="/login" style={{ color: "var(--primary)", fontWeight: 800 }}>
                Back to Sign In
              </Link>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}

function passwordStrength(pwd) {
  let score = 0;
  if (pwd.length >= 8) score++;
  if (pwd.length >= 12) score++;
  if (/[A-Z]/.test(pwd) && /[a-z]/.test(pwd)) score++;
  if (/[0-9]/.test(pwd) && /[^A-Za-z0-9]/.test(pwd)) score++;

  const levels = [
    { score: 1, label: "Weak",      color: "#f87171" },
    { score: 2, label: "Fair",      color: "#fb923c" },
    { score: 3, label: "Good",      color: "#fbbf24" },
    { score: 4, label: "Strong",    color: "#86efac" },
  ];

  return levels[Math.max(0, Math.min(score - 1, 3))];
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
  padding: 14,
  borderRadius: 12,
  border: "1px solid rgba(134,239,172,0.3)",
  background: "rgba(134,239,172,0.08)",
  color: "#86efac",
  fontWeight: 800,
  lineHeight: 1.6,
};
