import { useState, useRef } from "react";
import api from "../api/client";

const ACCEPTED = ".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png";
const MAX_MB = 10;

const CATEGORIES = [
  { value: "design_spec", label: "Design Specification" },
  { value: "report", label: "Report" },
  { value: "contract", label: "Contract" },
  { value: "policy", label: "Policy" },
  { value: "manual", label: "Manual" },
  { value: "other", label: "Other" },
];

export default function UploadModal({ folder, onClose, onUploaded }) {
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("other");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const inputRef = useRef();

  const handleFileChange = (e) => {
    const selected = e.target.files[0];
    if (!selected) return;
    if (selected.size > MAX_MB * 1024 * 1024) {
      setError(`File is too large. Maximum size is ${MAX_MB} MB.`);
      return;
    }
    setError("");
    setFile(selected);
    if (!title) setTitle(selected.name);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    const dropped = e.dataTransfer.files[0];
    if (!dropped) return;
    if (dropped.size > MAX_MB * 1024 * 1024) {
      setError(`File is too large. Maximum size is ${MAX_MB} MB.`);
      return;
    }
    setError("");
    setFile(dropped);
    if (!title) setTitle(dropped.name);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!file) {
      setError("Please select a file to upload.");
      return;
    }
    const formData = new FormData();
    formData.append("folder", folder.id);
    formData.append("title", title || file.name);
    formData.append("category", category);
    formData.append("file", file);

    try {
      setLoading(true);
      // Do NOT set Content-Type manually — axios sets it automatically
      // with the correct multipart boundary when given a FormData object.
      const res = await api.post("/documents/", formData);
      onUploaded(res.data);
      onClose();
    } catch (err) {
      setError(err.response?.data?.error || "Upload failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={overlayStyle}>
      <div className="card" style={{ width: 460, maxWidth: "95%" }}>
        <h2 style={{ margin: "0 0 4px" }}>Upload Document</h2>
        <p style={{ margin: "0 0 16px", color: "var(--muted)", fontWeight: 700 }}>
          Uploading to <strong style={{ color: "var(--text)" }}>{folder.name}</strong>
        </p>

        <form onSubmit={handleSubmit}>
          <div
            onDrop={handleDrop}
            onDragOver={(e) => e.preventDefault()}
            onClick={() => inputRef.current.click()}
            style={dropZoneStyle(!!file)}
          >
            {file ? (
              <div style={{ textAlign: "center" }}>
                <div style={{ fontSize: 32 }}>{fileIcon(file.name)}</div>
                <div style={{ fontWeight: 700, marginTop: 8 }}>{file.name}</div>
                <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 4 }}>
                  {(file.size / 1024).toFixed(1)} KB — click to change
                </div>
              </div>
            ) : (
              <div style={{ textAlign: "center", color: "var(--muted)" }}>
                <div style={{ fontSize: 36 }}>📂</div>
                <div style={{ fontWeight: 700, marginTop: 8 }}>
                  Drag & drop or click to select
                </div>
                <div style={{ fontSize: 12, marginTop: 4 }}>
                  PDF, Word, Excel, JPG, PNG — max {MAX_MB} MB
                </div>
              </div>
            )}
            <input
              ref={inputRef}
              type="file"
              accept={ACCEPTED}
              onChange={handleFileChange}
              style={{ display: "none" }}
            />
          </div>

          <div className="field">
            <label className="label">Document Title</label>
            <input
              className="input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Leave blank to use filename"
            />
          </div>

          <div className="field">
            <label className="label">Category</label>
            <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </div>

          {error && (
            <div style={{ color: "#ff8f8f", fontWeight: 700, marginTop: 8 }}>{error}</div>
          )}

          <div className="actions">
            <button type="button" className="btn" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn primary" disabled={loading || !file}>
              {loading ? "Uploading..." : "Upload"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function fileIcon(name) {
  const ext = name.split(".").pop().toLowerCase();
  if (ext === "pdf") return "📄";
  if (["doc", "docx"].includes(ext)) return "📝";
  if (["xls", "xlsx"].includes(ext)) return "📊";
  if (["jpg", "jpeg", "png"].includes(ext)) return "🖼️";
  return "📎";
}

const overlayStyle = {
  position: "fixed", inset: 0,
  background: "rgba(0,0,0,0.6)",
  display: "grid", placeItems: "center",
  zIndex: 1000,
};

const dropZoneStyle = (hasFile) => ({
  border: `2px dashed ${hasFile ? "rgba(79,110,247,0.55)" : "var(--border)"}`,
  borderRadius: 12,
  padding: "28px 20px",
  cursor: "pointer",
  marginBottom: 12,
  background: hasFile ? "rgba(79,110,247,0.06)" : "var(--panel-2)",
  transition: "border-color 0.2s, background 0.2s",
});
