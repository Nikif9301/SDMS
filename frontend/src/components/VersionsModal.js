import { useEffect, useState, useRef } from "react";
import api from "../api/client";

export default function VersionsModal({ doc, canEdit, onClose, onVersionUploaded }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Upload new version
  const [showUpload, setShowUpload] = useState(false);
  const [file, setFile] = useState(null);
  const [note, setNote] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const fileRef = useRef(null);

  useEffect(() => {
    api.get(`/documents/${doc.id}/versions/`)
      .then((res) => setData(res.data))
      .catch(() => setError("Failed to load version history."))
      .finally(() => setLoading(false));
  }, [doc.id]);

  useEffect(() => {
    const handler = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) return;
    setUploadError("");
    setUploading(true);
    const form = new FormData();
    form.append("file", file);
    if (note.trim()) form.append("note", note.trim());
    try {
      const res = await api.post(`/documents/${doc.id}/upload-version/`, form);
      // Refresh version list
      const updated = await api.get(`/documents/${doc.id}/versions/`);
      setData(updated.data);
      setShowUpload(false);
      setFile(null);
      setNote("");
      if (fileRef.current) fileRef.current.value = "";
      onVersionUploaded(res.data);
    } catch (err) {
      setUploadError(err.response?.data?.error || "Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const handleDownloadVersion = async (docId, versionId, title, vNum) => {
    try {
      const res = await api.get(
        `/documents/${docId}/versions/${versionId}/download/`,
        { responseType: "blob" }
      );
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = `v${vNum}_${title}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      setError("Download failed.");
    }
  };

  return (
    <div
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", display: "grid", placeItems: "center", zIndex: 1000 }}
      onClick={onClose}
    >
      <div
        style={{
          background: "var(--panel)", border: "1px solid var(--border)",
          borderRadius: 16, width: "100%", maxWidth: 560,
          maxHeight: "80vh", display: "flex", flexDirection: "column", overflow: "hidden",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{ padding: "18px 20px 14px", borderBottom: "1px solid var(--border)" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 16, fontWeight: 900 }}>Version History</h2>
              <div style={{ fontSize: 12, color: "var(--muted)", fontWeight: 700, marginTop: 2 }}>{doc.title}</div>
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              {canEdit && !showUpload && (
                <button className="btn primary" style={{ padding: "6px 12px", fontSize: 12 }} onClick={() => setShowUpload(true)}>
                  + Upload New Version
                </button>
              )}
              <button onClick={onClose} style={{ background: "none", border: 0, color: "var(--muted)", cursor: "pointer", fontSize: 20 }}>×</button>
            </div>
          </div>
        </div>

        {/* Upload form */}
        {showUpload && (
          <div style={{ padding: "14px 20px", borderBottom: "1px solid var(--border)", background: "var(--panel-2)" }}>
            <form onSubmit={handleUpload} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ fontWeight: 800, fontSize: 13 }}>Upload New Version</div>
              <input
                ref={fileRef}
                type="file"
                accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png"
                onChange={(e) => setFile(e.target.files[0] || null)}
                style={{ color: "var(--text)", fontSize: 13 }}
                required
              />
              <input
                className="input"
                placeholder="Version note (optional) — e.g. Updated pricing section"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={255}
              />
              {uploadError && <div style={{ color: "#ff8f8f", fontWeight: 700, fontSize: 12 }}>{uploadError}</div>}
              <div style={{ display: "flex", gap: 8 }}>
                <button type="submit" className="btn primary" disabled={uploading || !file}>
                  {uploading ? "Uploading..." : "Upload"}
                </button>
                <button type="button" className="btn" onClick={() => { setShowUpload(false); setFile(null); setNote(""); setUploadError(""); }}>
                  Cancel
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Version list */}
        <div style={{ flex: 1, overflowY: "auto", padding: "14px 20px", display: "flex", flexDirection: "column", gap: 10 }}>
          {loading && <div style={{ color: "var(--muted)", fontWeight: 700 }}>Loading...</div>}
          {error && <div style={{ color: "#ff8f8f", fontWeight: 700 }}>{error}</div>}

          {data && (
            <>
              {/* Current version */}
              <VersionRow
                vNum={data.current.version_number}
                title={data.current.title}
                uploadedBy={data.current.uploaded_by}
                uploadedAt={data.current.uploaded_at}
                note=""
                isCurrent
              />

              {/* History */}
              {data.history.length === 0 && (
                <div style={{ color: "var(--muted)", fontWeight: 700, fontSize: 13, textAlign: "center", padding: "12px 0" }}>
                  No previous versions yet.
                </div>
              )}
              {data.history.map((v) => (
                <VersionRow
                  key={v.id}
                  vNum={v.version_number}
                  title={v.title}
                  uploadedBy={v.uploaded_by}
                  uploadedAt={v.uploaded_at}
                  note={v.note}
                  onDownload={() => handleDownloadVersion(doc.id, v.id, v.title, v.version_number)}
                />
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function VersionRow({ vNum, title, uploadedBy, uploadedAt, note, isCurrent, onDownload }) {
  return (
    <div style={{
      display: "flex", alignItems: "center", gap: 12,
      padding: "10px 14px", borderRadius: 10,
      background: isCurrent ? "rgba(96,165,250,0.08)" : "var(--panel-2)",
      border: `1px solid ${isCurrent ? "rgba(96,165,250,0.3)" : "var(--border)"}`,
    }}>
      {/* Version badge */}
      <div style={{
        width: 40, height: 40, borderRadius: 10, flexShrink: 0,
        background: isCurrent ? "rgba(96,165,250,0.2)" : "var(--panel)",
        border: `1px solid ${isCurrent ? "rgba(96,165,250,0.4)" : "var(--border)"}`,
        display: "grid", placeItems: "center",
        fontWeight: 900, fontSize: 13,
        color: isCurrent ? "#60a5fa" : "var(--muted)",
      }}>
        v{vNum}
      </div>

      {/* Info */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontWeight: 800, fontSize: 13, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {title}
          </span>
          {isCurrent && (
            <span style={{ fontSize: 10, fontWeight: 900, color: "#60a5fa", background: "rgba(96,165,250,0.15)", padding: "2px 7px", borderRadius: 4, flexShrink: 0 }}>
              CURRENT
            </span>
          )}
        </div>
        <div style={{ fontSize: 11, color: "var(--muted)", fontWeight: 700, marginTop: 2 }}>
          {uploadedBy} · {new Date(uploadedAt).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
        </div>
        {note && (
          <div style={{ fontSize: 12, color: "var(--text)", fontWeight: 700, marginTop: 3, fontStyle: "italic" }}>
            "{note}"
          </div>
        )}
      </div>

      {/* Download old version */}
      {!isCurrent && (
        <button
          className="btn"
          style={{ padding: "4px 10px", fontSize: 12, flexShrink: 0 }}
          onClick={onDownload}
        >
          Download
        </button>
      )}
    </div>
  );
}
