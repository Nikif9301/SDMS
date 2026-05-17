import { useEffect, useState } from "react";
import api from "../api/client";

export default function SettingsPage() {
  const [totpEnabled, setTotpEnabled] = useState(false);
  const [loading, setLoading] = useState(true);

  // GDPR state
  const [exporting, setExporting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  // Setup flow
  const [setupStep, setSetupStep] = useState(null); // null | 'scan' | 'verify'
  const [qrCode, setQrCode] = useState("");
  const [secret, setSecret] = useState("");
  const [verifyCode, setVerifyCode] = useState("");
  const [verifyError, setVerifyError] = useState("");
  const [verifying, setVerifying] = useState(false);

  // Disable flow
  const [showDisable, setShowDisable] = useState(false);
  const [disableCode, setDisableCode] = useState("");
  const [disableError, setDisableError] = useState("");
  const [disabling, setDisabling] = useState(false);

  const [successMsg, setSuccessMsg] = useState("");

  useEffect(() => {
    api.get("/auth/totp/status/")
      .then((res) => setTotpEnabled(res.data.totp_enabled))
      .finally(() => setLoading(false));
  }, []);

  // ── Enable flow ──────────────────────────
  const handleStartSetup = async () => {
    setSuccessMsg("");
    setVerifyError("");
    try {
      const res = await api.post("/auth/totp/setup/");
      setQrCode(res.data.qr_code);
      setSecret(res.data.secret);
      setSetupStep("scan");
    } catch {
      setVerifyError("Failed to start setup. Please try again.");
    }
  };

  const handleVerifySetup = async (e) => {
    e.preventDefault();
    setVerifyError("");
    setVerifying(true);
    try {
      await api.post("/auth/totp/verify-setup/", { code: verifyCode });
      setTotpEnabled(true);
      setSetupStep(null);
      setVerifyCode("");
      setSuccessMsg("Authenticator app enabled. You will now use it to log in.");
    } catch (err) {
      setVerifyError(err.response?.data?.error || "Invalid code.");
    } finally {
      setVerifying(false);
    }
  };

  // ── Disable flow ─────────────────────────
  const handleDisable = async (e) => {
    e.preventDefault();
    setDisableError("");
    setDisabling(true);
    try {
      await api.post("/auth/totp/disable/", { code: disableCode });
      setTotpEnabled(false);
      setShowDisable(false);
      setDisableCode("");
      setSuccessMsg("Authenticator app disabled. Login OTP will be sent by email.");
    } catch (err) {
      setDisableError(err.response?.data?.error || "Invalid code.");
    } finally {
      setDisabling(false);
    }
  };

  const handleExportData = async () => {
    setExporting(true);
    try {
      const res = await api.get("/me/export/", { responseType: "blob" });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      const today = new Date().toISOString().slice(0, 10).replace(/-/g, "");
      a.download = `my_data_${today}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      alert("Export failed. Please try again.");
    } finally {
      setExporting(false);
    }
  };

  const handleDeleteAccount = async () => {
    setDeleting(true);
    setDeleteError("");
    try {
      await api.delete("/me/delete/");
      localStorage.clear();
      window.location.href = "/login";
    } catch (err) {
      setDeleteError(err.response?.data?.error || "Deletion failed. Please try again.");
      setDeleting(false);
    }
  };

  if (loading) return <div style={{ color: "var(--muted)", fontWeight: 700 }}>Loading...</div>;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20, maxWidth: 600 }}>
      <h1 style={{ margin: 0, fontSize: 22, fontWeight: 900 }}>Settings</h1>

      {successMsg && (
        <div style={{
          padding: "12px 16px", borderRadius: 10,
          background: "rgba(134,239,172,0.1)", border: "1px solid rgba(134,239,172,0.3)",
          color: "#86efac", fontWeight: 700, fontSize: 13,
        }}>
          {successMsg}
        </div>
      )}

      {/* ── Privacy & Data ── */}
      <div className="card" style={{ maxWidth: "none" }}>
        <h2 style={{ margin: "0 0 4px", fontSize: 16, fontWeight: 900 }}>Privacy & Data</h2>
        <p style={{ margin: "0 0 16px", color: "var(--muted)", fontWeight: 700, fontSize: 13 }}>
          Download a copy of your personal data or permanently delete your account.
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {/* Export */}
          <div style={{
            display: "flex", alignItems: "center", justifyContent: "space-between",
            padding: "12px 14px", borderRadius: 10,
            background: "var(--panel-2)", border: "1px solid var(--border)",
            flexWrap: "wrap", gap: 10,
          }}>
            <div>
              <div style={{ fontWeight: 800, fontSize: 13 }}>Export my data</div>
              <div style={{ fontSize: 12, color: "var(--muted)", fontWeight: 700, marginTop: 2 }}>
                Downloads a JSON file with your profile, folders, documents, comments and activity.
              </div>
            </div>
            <button className="btn" onClick={handleExportData} disabled={exporting}
              style={{ color: "#a78bfa", borderColor: "rgba(167,139,250,0.3)", flexShrink: 0 }}>
              {exporting ? "Exporting..." : "Export Data"}
            </button>
          </div>

          {/* Delete account */}
          <div style={{
            padding: "12px 14px", borderRadius: 10,
            background: "rgba(255,100,100,0.05)", border: "1px solid rgba(255,100,100,0.2)",
          }}>
            <div style={{ fontWeight: 800, fontSize: 13, color: "#ff8f8f", marginBottom: 4 }}>
              Delete my account
            </div>
            <div style={{ fontSize: 12, color: "var(--muted)", fontWeight: 700, marginBottom: 12 }}>
              Permanently deletes your account, all folders you own, documents you uploaded,
              and comments. This cannot be undone.
            </div>
            {!showDeleteConfirm ? (
              <button
                className="btn"
                style={{ color: "#ff8f8f", borderColor: "rgba(255,100,100,0.3)" }}
                onClick={() => setShowDeleteConfirm(true)}
              >
                Delete My Account
              </button>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div style={{ fontWeight: 800, fontSize: 13 }}>
                  Are you absolutely sure? This action cannot be undone.
                </div>
                {deleteError && (
                  <div style={{ color: "#ff8f8f", fontWeight: 700, fontSize: 12 }}>{deleteError}</div>
                )}
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    className="btn"
                    style={{ color: "#ff8f8f", borderColor: "rgba(255,100,100,0.3)" }}
                    onClick={handleDeleteAccount}
                    disabled={deleting}
                  >
                    {deleting ? "Deleting..." : "Yes, delete everything"}
                  </button>
                  <button className="btn" onClick={() => { setShowDeleteConfirm(false); setDeleteError(""); }}>
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Two-Factor Authentication ── */}
      <div className="card" style={{ maxWidth: "none" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 900 }}>Two-Factor Authentication</h2>
            <p style={{ margin: "4px 0 0", color: "var(--muted)", fontWeight: 700, fontSize: 13 }}>
              Secure your account with an authenticator app (Google Authenticator, Authy, etc.)
            </p>
          </div>
          <span style={{
            padding: "4px 12px", borderRadius: 20, fontSize: 12, fontWeight: 900,
            background: totpEnabled ? "rgba(134,239,172,0.15)" : "rgba(163,177,198,0.15)",
            color: totpEnabled ? "#86efac" : "var(--muted)",
          }}>
            {totpEnabled ? "Enabled" : "Disabled"}
          </span>
        </div>

        {/* Status description */}
        <div style={{
          padding: "12px 14px", borderRadius: 10,
          background: "var(--panel-2)", border: "1px solid var(--border)",
          fontSize: 13, fontWeight: 700, color: "var(--muted)", marginBottom: 16,
        }}>
          {totpEnabled
            ? "When you log in, you will be asked for a 6-digit code from your authenticator app instead of an email OTP."
            : "When you log in, a 6-digit OTP is sent to your email. Enable an authenticator app for faster, more secure logins."}
        </div>

        {/* Setup steps */}
        {!totpEnabled && !setupStep && (
          <button className="btn primary" onClick={handleStartSetup}>
            Enable Authenticator App
          </button>
        )}

        {setupStep === "scan" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={{ fontWeight: 800, fontSize: 14 }}>
              Step 1 — Scan this QR code with your authenticator app
            </div>
            <div style={{ display: "flex", gap: 20, alignItems: "flex-start", flexWrap: "wrap" }}>
              <img
                src={`data:image/png;base64,${qrCode}`}
                alt="TOTP QR Code"
                style={{ width: 180, height: 180, borderRadius: 10, border: "4px solid white" }}
              />
              <div style={{ flex: 1, minWidth: 200 }}>
                <div style={{ color: "var(--muted)", fontWeight: 700, fontSize: 13, marginBottom: 8 }}>
                  Can't scan? Enter this code manually:
                </div>
                <div style={{
                  padding: "8px 12px", borderRadius: 8, background: "var(--panel-2)",
                  border: "1px solid var(--border)", fontFamily: "monospace",
                  fontSize: 14, fontWeight: 900, letterSpacing: "0.15em", wordBreak: "break-all",
                }}>
                  {secret}
                </div>
              </div>
            </div>

            <div style={{ fontWeight: 800, fontSize: 14 }}>
              Step 2 — Enter the 6-digit code from your app to confirm
            </div>
            <form onSubmit={handleVerifySetup} style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
              <input
                className="input"
                placeholder="6-digit code"
                value={verifyCode}
                onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                maxLength={6}
                style={{ width: 160, letterSpacing: "0.2em", fontSize: 18, textAlign: "center" }}
                autoFocus
              />
              <button type="submit" className="btn primary" disabled={verifying || verifyCode.length < 6}>
                {verifying ? "Verifying..." : "Activate"}
              </button>
              <button type="button" className="btn" onClick={() => { setSetupStep(null); setVerifyCode(""); }}>
                Cancel
              </button>
            </form>
            {verifyError && (
              <div style={{ color: "#ff8f8f", fontWeight: 700, fontSize: 13 }}>{verifyError}</div>
            )}
          </div>
        )}

        {totpEnabled && !showDisable && (
          <button
            className="btn"
            style={{ color: "#ff8f8f", borderColor: "rgba(255,100,100,0.3)" }}
            onClick={() => { setShowDisable(true); setDisableCode(""); setDisableError(""); }}
          >
            Disable Authenticator App
          </button>
        )}

        {totpEnabled && showDisable && (
          <div>
            <div style={{ fontWeight: 800, fontSize: 14, marginBottom: 10 }}>
              Enter your current authenticator code to disable
            </div>
            <form onSubmit={handleDisable} style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
              <input
                className="input"
                placeholder="6-digit code"
                value={disableCode}
                onChange={(e) => setDisableCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                maxLength={6}
                style={{ width: 160, letterSpacing: "0.2em", fontSize: 18, textAlign: "center" }}
                autoFocus
              />
              <button type="submit" className="btn" style={{ color: "#ff8f8f", borderColor: "rgba(255,100,100,0.3)" }} disabled={disabling || disableCode.length < 6}>
                {disabling ? "Disabling..." : "Confirm Disable"}
              </button>
              <button type="button" className="btn" onClick={() => setShowDisable(false)}>
                Cancel
              </button>
            </form>
            {disableError && (
              <div style={{ color: "#ff8f8f", fontWeight: 700, fontSize: 13, marginTop: 8 }}>{disableError}</div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
