import { useState } from "react";
import { Link } from "react-router-dom";
import api from "../api/client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!email.trim()) {
      setError("Please enter your email address.");
      return;
    }

    try {
      setLoading(true);
      await api.post("/auth/forgot-password/", { email });
      setSubmitted(true);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={pageStyle}>
      <div className="card" style={{ width: 380, maxWidth: "100%" }}>
        <h2 style={{ margin: 0 }}>Reset Password</h2>
        <p style={{ marginTop: 6, color: "var(--muted)", fontWeight: 700 }}>
          Enter your email and we'll send you a reset link.
        </p>

        {submitted ? (
          <div style={{ marginTop: 20 }}>
            <div style={successStyle}>
              ✓ If that email is registered, a reset link has been sent. Check your inbox.
            </div>
            <p style={{ fontSize: 13, color: "var(--muted)", marginTop: 14 }}>
              Didn't receive it? Check your spam folder or{" "}
              <button
                onClick={() => { setSubmitted(false); setEmail(""); }}
                style={{ background: "none", border: 0, color: "var(--primary)", fontWeight: 800, cursor: "pointer", padding: 0, fontSize: 13 }}
              >
                try again
              </button>.
            </p>
            <Link
              to="/login"
              style={{ display: "block", textAlign: "center", marginTop: 10, color: "var(--primary)", fontWeight: 800, fontSize: 13 }}
            >
              Back to Sign In
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ marginTop: 16 }}>
            <div className="field">
              <label className="label">Email Address</label>
              <input
                className="input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@techbuild.com"
                autoFocus
                autoComplete="email"
              />
            </div>

            {error && <div style={errorStyle}>{error}</div>}

            <button
              type="submit"
              className="btn primary"
              style={{ width: "100%", marginTop: 14 }}
              disabled={loading}
            >
              {loading ? "Sending..." : "Send Reset Link"}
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
