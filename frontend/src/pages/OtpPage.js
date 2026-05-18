import { useState, useEffect, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import api from "../api/client";

export default function OtpPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const userId = location.state?.user_id;
  const isTOTP = location.state?.totp === true;

  const [digits, setDigits] = useState(["", "", "", "", "", ""]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [resent, setResent] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const inputRefs = useRef([]);

  // Redirect to login if we arrived without a user_id
  useEffect(() => {
    if (!userId) navigate("/login", { replace: true });
  }, [userId, navigate]);

  // Countdown timer for resend cooldown
  useEffect(() => {
    if (countdown <= 0) return;
    const t = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [countdown]);

  const otp = digits.join("");

  const handleDigit = (index, value) => {
    if (!/^\d?$/.test(value)) return;
    const next = [...digits];
    next[index] = value;
    setDigits(next);
    if (value && index < 5) inputRefs.current[index + 1]?.focus();
  };

  const handleKeyDown = (index, e) => {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    const next = [...digits];
    pasted.split("").forEach((ch, i) => { next[i] = ch; });
    setDigits(next);
    inputRefs.current[Math.min(pasted.length, 5)]?.focus();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (otp.length < 6) {
      setError("Please enter the full 6-digit code.");
      return;
    }
    try {
      setLoading(true);
      const res = await api.post("/auth/verify-otp/", { user_id: userId, otp });
      localStorage.setItem("access", res.data.access);
      localStorage.setItem("refresh", res.data.refresh);
      localStorage.setItem("auth", "true");
      localStorage.setItem("user_role", res.data.user.role);
      localStorage.setItem("user_email", res.data.user.email);
      navigate("/", { replace: true });
    } catch (err) {
      setError(err.response?.data?.error || "Invalid or expired code.");
      setDigits(["", "", "", "", "", ""]);
      inputRefs.current[0]?.focus();
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setError("");
    try {
      await api.post("/auth/resend-otp/", { user_id: userId });
      setResent(true);
      setCountdown(60);
    } catch (err) {
      setError("Failed to resend code. Please try again.");
    }
  };

  return (
    <div style={pageStyle}>
      <div className="card" style={{ width: 380, maxWidth: "100%" }}>
        <h2 style={{ margin: 0 }}>Two-Factor Verification</h2>
        <p style={{ marginTop: 6, color: "var(--muted)", fontWeight: 700 }}>
          {isTOTP
            ? "Enter the 6-digit code from your authenticator app."
            : "Enter the 6-digit code sent to your email."}
        </p>

        <form onSubmit={handleSubmit} style={{ marginTop: 20 }}>
          {/* OTP digit inputs */}
          <div style={{ display: "flex", gap: 8, justifyContent: "center", marginBottom: 20 }}>
            {digits.map((d, i) => (
              <input
                key={i}
                ref={(el) => { inputRefs.current[i] = el; }}
                className="input"
                type="text"
                inputMode="numeric"
                maxLength={1}
                value={d}
                onChange={(e) => handleDigit(i, e.target.value)}
                onKeyDown={(e) => handleKeyDown(i, e)}
                onPaste={i === 0 ? handlePaste : undefined}
                style={{
                  width: 46,
                  height: 54,
                  textAlign: "center",
                  fontSize: 22,
                  fontWeight: 900,
                  padding: 0,
                }}
                autoFocus={i === 0}
              />
            ))}
          </div>

          {error && <div style={errorStyle}>{error}</div>}

          {resent && (
            <div style={{ color: "#86efac", fontWeight: 700, marginBottom: 10, textAlign: "center" }}>
              A new code has been sent.
            </div>
          )}

          <button
            type="submit"
            className="btn primary"
            style={{ width: "100%", marginTop: 4 }}
            disabled={loading || otp.length < 6}
          >
            {loading ? "Verifying..." : "Verify"}
          </button>

          {!isTOTP && (
            <div style={{ textAlign: "center", marginTop: 14 }}>
              {countdown > 0 ? (
                <span style={{ color: "var(--muted)", fontWeight: 700 }}>
                  Resend in {countdown}s
                </span>
              ) : (
                <button
                  type="button"
                  onClick={handleResend}
                  style={{ background: "none", border: 0, color: "var(--primary)", fontWeight: 800, cursor: "pointer" }}
                >
                  Resend code
                </button>
              )}
            </div>
          )}

          <div style={{ textAlign: "center", marginTop: 10 }}>
            <button
              type="button"
              onClick={() => navigate("/login")}
              style={{ background: "none", border: 0, color: "var(--muted)", fontWeight: 700, cursor: "pointer", fontSize: 13 }}
            >
              Back to login
            </button>
          </div>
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
  padding: 10,
  borderRadius: 12,
  border: "1px solid var(--border)",
  background: "var(--panel-2)",
  color: "#ffb4b4",
  fontWeight: 800,
  marginBottom: 12,
};
