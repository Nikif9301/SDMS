import { useState, useEffect } from "react";
import api from "../api/client";

export default function ShareModal({ folder, onClose }) {
  const [shares, setShares] = useState([]);
  const [email, setEmail] = useState("");
  const [permission, setPermission] = useState("view");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.get(`/folders/${folder.id}/shares/`)
      .then((res) => setShares(res.data))
      .catch(() => setError("Failed to load current shares."));
  }, [folder.id]);

  const handleAdd = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    if (!email.trim()) { setError("Please enter an email address."); return; }

    try {
      setLoading(true);
      const res = await api.post(`/folders/${folder.id}/shares/`, { email: email.trim(), permission });
      // update_or_create: replace existing entry if present
      setShares((prev) => {
        const filtered = prev.filter((s) => s.shared_with_email !== res.data.shared_with_email);
        return [...filtered, res.data];
      });
      setSuccess(`Shared with ${res.data.shared_with_email} (${res.data.permission}).`);
      setEmail("");
    } catch (err) {
      setError(err.response?.data?.error || "Failed to share folder.");
    } finally {
      setLoading(false);
    }
  };

  const handleRevoke = async (share) => {
    try {
      await api.delete(`/folders/${folder.id}/shares/${share.id}/`);
      setShares((prev) => prev.filter((s) => s.id !== share.id));
    } catch {
      setError("Failed to revoke access.");
    }
  };

  // Escape to close
  useEffect(() => {
    const fn = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, [onClose]);

  return (
    <div style={overlayStyle} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="card" style={{ width: 480, maxWidth: "95%", maxHeight: "90vh", overflowY: "auto" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
          <h2 style={{ margin: 0 }}>Share Folder</h2>
          <button className="btn" style={{ padding: "4px 10px" }} onClick={onClose}>✕</button>
        </div>
        <p style={{ margin: "0 0 18px", color: "var(--muted)", fontWeight: 700 }}>
          📁 {folder.name}
        </p>

        {/* Add share form */}
        <form onSubmit={handleAdd}>
          <div className="field" style={{ margin: 0 }}>
            <label className="label">Invite by email</label>
            <div style={{ display: "flex", gap: 8 }}>
              <input
                className="input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="colleague@techbuild.com"
                style={{ flex: 1 }}
              />
              <select
                className="input"
                value={permission}
                onChange={(e) => setPermission(e.target.value)}
                style={{ width: 90 }}
              >
                <option value="view">View</option>
                <option value="edit">Edit</option>
              </select>
              <button className="btn primary" type="submit" disabled={loading}
                style={{ whiteSpace: "nowrap" }}>
                {loading ? "..." : "Share"}
              </button>
            </div>
            <div className="help" style={{ marginTop: 6 }}>
              <strong style={{ color: "var(--text)" }}>View</strong> — download &amp; preview only.{" "}
              <strong style={{ color: "var(--text)" }}>Edit</strong> — can also upload &amp; reserve.
            </div>
          </div>

          {error && <div style={{ color: "#ff8f8f", fontWeight: 700, marginTop: 10 }}>{error}</div>}
          {success && <div style={{ color: "#86efac", fontWeight: 700, marginTop: 10 }}>✓ {success}</div>}
        </form>

        {/* Current shares */}
        <div style={{ marginTop: 20 }}>
          <div style={{ fontSize: 12, fontWeight: 900, color: "var(--muted)", marginBottom: 8 }}>
            SHARED WITH ({shares.length})
          </div>

          {shares.length === 0 ? (
            <div style={{ color: "var(--muted)", fontSize: 13, fontWeight: 700, padding: "10px 0" }}>
              Not shared with anyone yet.
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {shares.map((share) => (
                <div key={share.id} style={shareRowStyle}>
                  <div className="avatar" style={{ width: 32, height: 32, fontSize: 13, flexShrink: 0 }}>
                    {share.shared_with_email[0].toUpperCase()}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 800, fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {share.shared_with_name}
                    </div>
                    <div style={{ fontSize: 12, color: "var(--muted)" }}>{share.shared_with_email}</div>
                  </div>
                  <span style={{
                    ...permBadge,
                    color: share.permission === "edit" ? "#86efac" : "#60a5fa",
                    background: share.permission === "edit" ? "#86efac22" : "#60a5fa22",
                  }}>
                    {share.permission}
                  </span>
                  <button
                    className="btn"
                    style={{ padding: "4px 9px", fontSize: 12, color: "#ff8f8f", borderColor: "rgba(255,100,100,0.3)" }}
                    onClick={() => handleRevoke(share)}
                  >
                    Revoke
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const overlayStyle = {
  position: "fixed", inset: 0,
  background: "rgba(0,0,0,0.6)",
  display: "grid", placeItems: "center",
  zIndex: 1000,
};
const shareRowStyle = {
  display: "flex", alignItems: "center", gap: 10,
  padding: "10px 12px",
  borderRadius: 10,
  border: "1px solid var(--border)",
  background: "var(--panel-2)",
};
const permBadge = {
  padding: "2px 8px", borderRadius: 6,
  fontSize: 12, fontWeight: 800,
  flexShrink: 0,
};
