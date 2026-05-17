import { useState } from "react";
import api from "../api/client";

export default function PinModal({ folder, onSuccess, onCancel }) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!pin) {
      setError("Please enter the PIN.");
      return;
    }

    try {
      setLoading(true);
      const res = await api.post(`/folders/${folder.id}/verify-pin/`, { pin });
      if (res.data.valid) {
        onSuccess(folder);
      }
    } catch (err) {
      setError("Incorrect PIN. Please try again.");
      setPin("");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={overlayStyle}>
      <div className="card" style={{ width: 360, maxWidth: "90%" }}>
        <h2 style={{ margin: "0 0 6px" }}>🔒 Protected Folder</h2>
        <p style={{ margin: "0 0 16px", color: "var(--muted)", fontWeight: 700 }}>
          Enter the PIN to access <strong style={{ color: "var(--text)" }}>{folder.name}</strong>
        </p>

        <form onSubmit={handleSubmit}>
          <div className="field">
            <label className="label">PIN</label>
            <input
              className="input"
              type="password"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="Enter PIN"
              autoFocus
            />
          </div>

          {error && (
            <div style={{ color: "#ff8f8f", fontWeight: 700, marginTop: 8 }}>
              {error}
            </div>
          )}

          <div className="actions">
            <button type="button" className="btn" onClick={onCancel}>
              Cancel
            </button>
            <button type="submit" className="btn primary" disabled={loading}>
              {loading ? "Verifying..." : "Unlock"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

const overlayStyle = {
  position: "fixed",
  inset: 0,
  background: "rgba(0,0,0,0.6)",
  display: "grid",
  placeItems: "center",
  zIndex: 1000,
};
