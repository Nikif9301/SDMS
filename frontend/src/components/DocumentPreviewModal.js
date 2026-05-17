import { useEffect, useState } from "react";
import api from "../api/client";

export default function DocumentPreviewModal({ doc, onClose }) {
  const [blobUrl, setBlobUrl] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const ext = (doc.title || "").split(".").pop().toLowerCase();
  const isImage = ["jpg", "jpeg", "png", "gif", "webp"].includes(ext);
  const isPdf   = ext === "pdf";
  const isOffice = ["doc", "docx", "xls", "xlsx"].includes(ext);

  useEffect(() => {
    let cancelled = false;
    let createdUrl = null;

    api.get(`/documents/${doc.id}/download/`, { responseType: "blob" })
      .then((res) => {
        if (cancelled) return;
        createdUrl = URL.createObjectURL(res.data);
        setBlobUrl(createdUrl);
      })
      .catch(() => { if (!cancelled) setError("Could not load file for preview."); })
      .finally(() => { if (!cancelled) setLoading(false); });

    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [doc.id]);

  // Escape key to close
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div style={overlayStyle} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div style={modalStyle}>

        {/* ── Header ── */}
        <div style={headerStyle}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
            <span style={{ fontSize: 20 }}>{fileIcon(ext)}</span>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 900, fontSize: 15, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {doc.title}
              </div>
              <div style={{ fontSize: 11, color: "var(--muted)", fontWeight: 700, marginTop: 2 }}>
                {CATEGORY_LABELS[doc.category] || doc.category} •{" "}
                {new Date(doc.uploaded_at).toLocaleDateString("en-GB")}
              </div>
            </div>
          </div>

          <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>
            {blobUrl && (
              <a
                href={blobUrl}
                download={doc.title}
                className="btn"
                style={{ padding: "6px 12px", fontSize: 13, textDecoration: "none" }}
              >
                Download
              </a>
            )}
            <button className="btn" style={{ padding: "6px 12px", fontSize: 13 }} onClick={onClose}>
              ✕ Close
            </button>
          </div>
        </div>

        {/* ── Body ── */}
        <div style={bodyStyle}>

          {loading && (
            <div style={centredStyle}>
              <div style={{ color: "var(--muted)", fontWeight: 700 }}>Loading preview…</div>
            </div>
          )}

          {error && (
            <div style={centredStyle}>
              <div style={{ color: "#ff8f8f", fontWeight: 700 }}>{error}</div>
            </div>
          )}

          {!loading && !error && (
            <>
              {/* IMAGE */}
              {isImage && blobUrl && (
                <div style={{ ...centredStyle, padding: 20, overflow: "auto" }}>
                  <img
                    src={blobUrl}
                    alt={doc.title}
                    style={{
                      maxWidth: "100%",
                      maxHeight: "calc(85vh - 80px)",
                      objectFit: "contain",
                      borderRadius: 8,
                      boxShadow: "0 4px 24px rgba(0,0,0,0.5)",
                    }}
                  />
                </div>
              )}

              {/* PDF — blob URL sidesteps X-Frame-Options */}
              {isPdf && blobUrl && (
                <iframe
                  src={blobUrl}
                  title={doc.title}
                  style={{ width: "100%", height: "100%", border: "none", display: "block" }}
                />
              )}

              {/* WORD / EXCEL */}
              {isOffice && (
                <div style={{ ...centredStyle, flexDirection: "column", gap: 16, padding: 40 }}>
                  <div style={{ fontSize: 56 }}>{fileIcon(ext)}</div>
                  <div style={{ fontWeight: 900, fontSize: 18 }}>{doc.title}</div>
                  <div style={{ color: "var(--muted)", fontWeight: 700, textAlign: "center", maxWidth: 360 }}>
                    In-browser preview is not available for Word and Excel files.
                    Download the file to open it in your desktop application.
                  </div>
                  {blobUrl && (
                    <a
                      href={blobUrl}
                      download={doc.title}
                      className="btn primary"
                      style={{ padding: "10px 20px", textDecoration: "none", marginTop: 8 }}
                    >
                      Download to Open
                    </a>
                  )}
                </div>
              )}

              {/* OTHER */}
              {!isImage && !isPdf && !isOffice && blobUrl && (
                <div style={{ ...centredStyle, flexDirection: "column", gap: 12, padding: 40 }}>
                  <div style={{ fontSize: 48 }}>📎</div>
                  <div style={{ color: "var(--muted)", fontWeight: 700 }}>
                    Preview not available for this file type.
                  </div>
                  <a
                    href={blobUrl}
                    download={doc.title}
                    className="btn primary"
                    style={{ padding: "10px 20px", textDecoration: "none" }}
                  >
                    Download File
                  </a>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function fileIcon(ext) {
  if (ext === "pdf") return "📄";
  if (["doc", "docx"].includes(ext)) return "📝";
  if (["xls", "xlsx"].includes(ext)) return "📊";
  if (["jpg", "jpeg", "png", "gif"].includes(ext)) return "🖼️";
  return "📎";
}

const CATEGORY_LABELS = {
  design_spec: "Design Specification",
  report: "Report",
  contract: "Contract",
  policy: "Policy",
  manual: "Manual",
  other: "Other",
};

const overlayStyle = {
  position: "fixed", inset: 0,
  background: "rgba(0,0,0,0.75)",
  display: "flex", alignItems: "center", justifyContent: "center",
  zIndex: 1000, padding: 20,
};
const modalStyle = {
  background: "var(--panel)",
  border: "1px solid var(--border)",
  borderRadius: "var(--radius)",
  boxShadow: "0 20px 60px rgba(0,0,0,0.5)",
  width: "90vw", maxWidth: 1000,
  height: "85vh",
  display: "flex", flexDirection: "column",
  overflow: "hidden",
};
const headerStyle = {
  display: "flex", alignItems: "center", justifyContent: "space-between",
  padding: "14px 18px",
  borderBottom: "1px solid var(--border)",
  background: "var(--panel-2)",
  gap: 12, flexShrink: 0,
};
const bodyStyle = {
  flex: 1, overflow: "hidden",
  position: "relative",
  background: "var(--bg)",
};
const centredStyle = {
  position: "absolute", inset: 0,
  display: "flex", alignItems: "center", justifyContent: "center",
};
