import { useEffect, useState, useRef } from "react";
import api from "../api/client";

export default function CommentsModal({ doc, onClose }) {
  const [comments, setComments] = useState([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState("");
  const bottomRef = useRef(null);

  useEffect(() => {
    api.get(`/documents/${doc.id}/comments/`)
      .then((res) => setComments(res.data))
      .catch(() => setError("Failed to load comments."))
      .finally(() => setLoading(false));
  }, [doc.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [comments]);

  useEffect(() => {
    const handler = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  const handlePost = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    setPosting(true);
    setError("");
    try {
      const res = await api.post(`/documents/${doc.id}/comments/`, { content: text.trim() });
      setComments((prev) => [...prev, res.data]);
      setText("");
    } catch (err) {
      setError(err.response?.data?.error || "Failed to post comment.");
    } finally {
      setPosting(false);
    }
  };

  const handleDelete = async (commentId) => {
    try {
      await api.delete(`/documents/${doc.id}/comments/${commentId}/`);
      setComments((prev) => prev.filter((c) => c.id !== commentId));
    } catch {
      setError("Failed to delete comment.");
    }
  };

  const initials = (name) => name.split(" ").map((w) => w[0]).join("").toUpperCase().slice(0, 2);

  return (
    <div
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", display: "grid", placeItems: "center", zIndex: 1000 }}
      onClick={onClose}
    >
      <div
        style={{
          background: "var(--panel)", border: "1px solid var(--border)",
          borderRadius: 16, width: "100%", maxWidth: 520,
          maxHeight: "80vh", display: "flex", flexDirection: "column",
          overflow: "hidden",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{ padding: "18px 20px 14px", borderBottom: "1px solid var(--border)" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 16, fontWeight: 900 }}>Comments</h2>
              <div style={{ fontSize: 12, color: "var(--muted)", fontWeight: 700, marginTop: 2 }}>{doc.title}</div>
            </div>
            <button
              onClick={onClose}
              style={{ background: "none", border: 0, color: "var(--muted)", cursor: "pointer", fontSize: 20, lineHeight: 1 }}
            >×</button>
          </div>
        </div>

        {/* Comment list */}
        <div style={{ flex: 1, overflowY: "auto", padding: "14px 20px", display: "flex", flexDirection: "column", gap: 12 }}>
          {loading && <div style={{ color: "var(--muted)", fontWeight: 700 }}>Loading...</div>}
          {!loading && comments.length === 0 && (
            <div style={{ color: "var(--muted)", fontWeight: 700, textAlign: "center", padding: "24px 0" }}>
              No comments yet. Be the first to add one.
            </div>
          )}
          {comments.map((c) => (
            <div key={c.id} style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
              <div style={{
                width: 32, height: 32, borderRadius: "50%", flexShrink: 0,
                background: "rgba(96,165,250,0.2)", color: "#60a5fa",
                display: "grid", placeItems: "center", fontWeight: 900, fontSize: 12,
              }}>
                {initials(c.user_name)}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 4 }}>
                  <span style={{ fontWeight: 900, fontSize: 13 }}>{c.user_name}</span>
                  <span style={{ fontSize: 11, color: "var(--muted)", fontWeight: 700 }}>
                    {new Date(c.created_at).toLocaleString("en-GB", {
                      day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit"
                    })}
                  </span>
                </div>
                <div style={{
                  background: "var(--panel-2)", border: "1px solid var(--border)",
                  borderRadius: 10, padding: "8px 12px",
                  fontSize: 13, fontWeight: 700, lineHeight: 1.5,
                  wordBreak: "break-word",
                }}>
                  {c.content}
                </div>
              </div>
              {c.is_own && (
                <button
                  onClick={() => handleDelete(c.id)}
                  style={{
                    background: "none", border: 0, cursor: "pointer",
                    color: "var(--muted)", fontSize: 14, padding: "4px",
                    flexShrink: 0, marginTop: 4,
                  }}
                  title="Delete comment"
                >🗑</button>
              )}
            </div>
          ))}
          <div ref={bottomRef} />
        </div>

        {/* Input */}
        <div style={{ padding: "12px 20px 16px", borderTop: "1px solid var(--border)" }}>
          {error && <div style={{ color: "#ff8f8f", fontWeight: 700, fontSize: 12, marginBottom: 8 }}>{error}</div>}
          <form onSubmit={handlePost} style={{ display: "flex", gap: 8 }}>
            <textarea
              className="input"
              placeholder="Add a comment..."
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handlePost(e); } }}
              rows={2}
              maxLength={1000}
              style={{ flex: 1, resize: "none", padding: "8px 12px", fontSize: 13 }}
            />
            <button
              type="submit"
              className="btn primary"
              style={{ alignSelf: "flex-end", padding: "8px 16px" }}
              disabled={posting || !text.trim()}
            >
              {posting ? "..." : "Post"}
            </button>
          </form>
          <div style={{ fontSize: 11, color: "var(--muted)", fontWeight: 700, marginTop: 4 }}>
            {text.length}/1000 · Enter to post, Shift+Enter for new line
          </div>
        </div>
      </div>
    </div>
  );
}
