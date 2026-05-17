import { useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../api/client";

export default function NewFolderPage() {
  const navigate = useNavigate();
  const [folderName, setFolderName] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleCreate = async (e) => {
    e.preventDefault();
    setError("");

    if (!folderName.trim()) {
      setError("Folder name is required.");
      return;
    }

    if (pin && pin.length < 4) {
      setError("PIN must be at least 4 characters.");
      return;
    }

    try {
      setLoading(true);
      await api.post("/folders/", {
        name: folderName.trim(),
        pin: pin || "",
      });
      navigate("/documents");
    } catch (err) {
      console.error(err);
      setError("Failed to create folder. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="card">
      <h2>Create New Folder</h2>
      <p style={{ marginTop: -6, color: "var(--muted)", fontWeight: 700 }}>
        Organise your documents into folders
      </p>

      <form onSubmit={handleCreate}>
        <div className="field">
          <label className="label">Folder Name *</label>
          <input
            className="input"
            value={folderName}
            onChange={(e) => setFolderName(e.target.value)}
            placeholder="e.g. HR Documents"
          />
        </div>

        <div className="field">
          <label className="label">PIN Protection (optional)</label>
          <input
            className="input"
            type="password"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            placeholder="Min. 4 characters"
          />
          <div className="help">
            Leave blank to create a folder without PIN protection.
          </div>
        </div>

        {error && (
          <div style={{ marginTop: 10, color: "#ff8f8f", fontWeight: 700 }}>
            {error}
          </div>
        )}

        <div className="actions">
          <button
            className="btn"
            type="button"
            onClick={() => { setFolderName(""); setPin(""); setError(""); }}
          >
            Reset
          </button>

          <button className="btn primary" type="submit" disabled={loading}>
            {loading ? "Creating..." : "Create Folder"}
          </button>
        </div>
      </form>
    </div>
  );
}
