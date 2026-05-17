import { useState } from "react";
import api from "../api/client";
import DocumentPreviewModal from "./DocumentPreviewModal";
import CommentsModal from "./CommentsModal";
import VersionsModal from "./VersionsModal";

const CATEGORY_LABELS = {
  design_spec: "Design Spec",
  report: "Report",
  contract: "Contract",
  policy: "Policy",
  manual: "Manual",
  other: "Other",
};

export default function DocumentTable({ documents, permission, selected, onSelectChange, onDeleted, onReserve, onRelease, onVersionUploaded }) {
  const canEdit = permission === "owner" || permission === "edit";
  const [previewDoc, setPreviewDoc] = useState(null);
  const [commentDoc, setCommentDoc] = useState(null);
  const [versionDoc, setVersionDoc] = useState(null);

  const allChecked = documents.length > 0 && documents.every((d) => selected?.includes(d.id));
  const toggleAll = () => {
    if (allChecked) onSelectChange([]);
    else onSelectChange(documents.map((d) => d.id));
  };
  const toggleOne = (id) => {
    if (selected?.includes(id)) onSelectChange(selected.filter((x) => x !== id));
    else onSelectChange([...(selected || []), id]);
  };

  const handleDownload = async (doc) => {
    try {
      const res = await api.get(`/documents/${doc.id}/download/`, { responseType: "blob" });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = doc.title;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      alert("Download failed.");
    }
  };

  const handleDelete = async (doc) => {
    if (!window.confirm(`Delete "${doc.title}"? This cannot be undone.`)) return;
    try {
      await api.delete(`/documents/${doc.id}/`);
      onDeleted(doc.id);
    } catch {
      alert("Failed to delete document.");
    }
  };

  if (documents.length === 0) {
    return (
      <div style={{ padding: "32px 0", textAlign: "center", color: "var(--muted)", fontWeight: 700 }}>
        No documents in this folder yet.
      </div>
    );
  }

  return (
    <>
      {previewDoc && (
        <DocumentPreviewModal doc={previewDoc} onClose={() => setPreviewDoc(null)} />
      )}
      {commentDoc && (
        <CommentsModal doc={commentDoc} onClose={() => setCommentDoc(null)} />
      )}
      {versionDoc && (
        <VersionsModal
          doc={versionDoc}
          canEdit={canEdit}
          onClose={() => setVersionDoc(null)}
          onVersionUploaded={(updated) => {
            setVersionDoc(null);
            onVersionUploaded?.(updated);
          }}
        />
      )}

      <div style={{ overflowX: "auto" }}>
        <table style={tableStyle}>
          <thead>
            <tr>
              <th style={{ ...thStyle, width: 36 }}>
                <input type="checkbox" checked={allChecked} onChange={toggleAll} />
              </th>
              <th style={thStyle}>Name</th>
              <th style={thStyle}>Category</th>
              <th style={{ ...thStyle, width: 130 }}>Uploaded</th>
              <th style={{ ...thStyle, width: 90 }}>Status</th>
              <th style={{ ...thStyle, width: 280, textAlign: "right" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {documents.map((doc) => (
              <tr key={doc.id} style={{ transition: "background 0.1s" }}>
                <td style={tdStyle}>
                  <input
                    type="checkbox"
                    checked={selected?.includes(doc.id) || false}
                    onChange={() => toggleOne(doc.id)}
                  />
                </td>
                <td style={tdStyle}>
                  <span style={{ marginRight: 8 }}>{fileIcon(doc.title)}</span>
                  {doc.title}
                  {doc.version > 1 && (
                    <span style={{
                      marginLeft: 6, fontSize: 10, fontWeight: 900,
                      color: "#a78bfa", background: "rgba(167,139,250,0.15)",
                      padding: "1px 6px", borderRadius: 4,
                    }}>
                      v{doc.version}
                    </span>
                  )}
                </td>
                <td style={tdStyle}>
                  <span style={categoryBadge}>
                    {CATEGORY_LABELS[doc.category] || doc.category}
                  </span>
                </td>
                <td style={{ ...tdStyle, color: "var(--muted)", fontSize: 13 }}>
                  {new Date(doc.uploaded_at).toLocaleDateString("en-GB", {
                    day: "2-digit", month: "short", year: "numeric",
                  })}
                </td>
                <td style={tdStyle}>
                  {doc.is_reserved ? (
                    <span
                      style={{ ...badgeBase, color: "#fbbf24", background: "#fbbf2422" }}
                      title={`Reserved by ${doc.reserved_by_email}`}
                    >
                      🔒 Reserved
                    </span>
                  ) : (
                    <span style={{ ...badgeBase, color: "#86efac", background: "#86efac22" }}>
                      ✓ Free
                    </span>
                  )}
                </td>
                <td style={{ ...tdStyle, textAlign: "right" }}>
                  <button
                    className="btn"
                    style={{ ...btnSm, color: "var(--primary)", borderColor: "rgba(79,110,247,0.35)" }}
                    onClick={() => setPreviewDoc(doc)}
                  >
                    Preview
                  </button>
                  <button className="btn" style={btnSm} onClick={() => handleDownload(doc)}>
                    Download
                  </button>
                  <button
                    className="btn"
                    style={{ ...btnSm, color: "#a78bfa", borderColor: "rgba(167,139,250,0.3)" }}
                    onClick={() => setCommentDoc(doc)}
                  >
                    Comments
                  </button>
                  <button
                    className="btn"
                    style={{ ...btnSm, color: "#34d399", borderColor: "rgba(52,211,153,0.3)" }}
                    onClick={() => setVersionDoc(doc)}
                  >
                    Versions
                  </button>
                  {canEdit && (doc.is_reserved ? (
                    <button
                      className="btn"
                      style={{ ...btnSm, color: "#fbbf24", borderColor: "rgba(251,191,36,0.3)" }}
                      onClick={() => onRelease(doc)}
                    >
                      Release
                    </button>
                  ) : (
                    <button
                      className="btn"
                      style={{ ...btnSm, color: "#60a5fa", borderColor: "rgba(96,165,250,0.3)" }}
                      onClick={() => onReserve(doc)}
                    >
                      Reserve
                    </button>
                  ))}
                  {canEdit && (
                    <button
                      className="btn"
                      style={{ ...btnSm, color: "#ff8f8f", borderColor: "rgba(255,100,100,0.3)" }}
                      onClick={() => handleDelete(doc)}
                    >
                      Delete
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function fileIcon(name) {
  const ext = (name || "").split(".").pop().toLowerCase();
  if (ext === "pdf") return "📄";
  if (["doc", "docx"].includes(ext)) return "📝";
  if (["xls", "xlsx"].includes(ext)) return "📊";
  if (["jpg", "jpeg", "png"].includes(ext)) return "🖼️";
  return "📎";
}

const tableStyle = { width: "100%", borderCollapse: "collapse" };
const thStyle = {
  textAlign: "left",
  padding: "9px 12px",
  fontSize: 12,
  fontWeight: 900,
  color: "var(--muted)",
  borderBottom: "1px solid var(--border)",
  background: "var(--panel-2)",
};
const tdStyle = {
  padding: "10px 12px",
  borderBottom: "1px solid var(--border)",
  fontWeight: 700,
  verticalAlign: "middle",
};
const btnSm = { padding: "4px 9px", fontSize: 12, marginLeft: 5 };
const badgeBase = { padding: "2px 8px", borderRadius: 6, fontSize: 12, fontWeight: 800 };
const categoryBadge = {
  padding: "2px 8px",
  borderRadius: 6,
  fontSize: 12,
  fontWeight: 800,
  background: "rgba(79,110,247,0.15)",
  color: "#7c9ef8",
};
