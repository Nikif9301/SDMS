import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../api/client";

const ACTION_LABELS = {
  login: "Signed in", logout: "Signed out", register: "Registered",
  upload: "Uploaded a file", download: "Downloaded a file",
  delete_doc: "Deleted a document", create_folder: "Created a folder",
  delete_folder: "Deleted a folder", reserve: "Reserved a document",
  release: "Released a document", search: "Performed a search",
  login_failed: "Failed login attempt", mfa_verified: "Completed MFA",
  rate_limited: "Rate limited",
};

const ACTION_COLORS = {
  upload: "#60a5fa", download: "#a78bfa", delete_doc: "#fb923c",
  delete_folder: "#fb923c", reserve: "#fbbf24", release: "#86efac",
  login: "#86efac", logout: "#a3b1c6", login_failed: "#f87171",
  rate_limited: "#f87171",
};

const CATEGORY_LABELS = {
  design_spec: "Design Spec", report: "Report", contract: "Contract",
  policy: "Policy", manual: "Manual", other: "Other",
};

function fileIcon(name) {
  const ext = (name || "").split(".").pop().toLowerCase();
  if (ext === "pdf") return "📄";
  if (["doc", "docx"].includes(ext)) return "📝";
  if (["xls", "xlsx"].includes(ext)) return "📊";
  if (["jpg", "jpeg", "png"].includes(ext)) return "🖼️";
  return "📎";
}

export default function DashboardPage() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();
  const role = localStorage.getItem("user_role") || "";
  const email = localStorage.getItem("user_email") || "";
  const firstName = email.split("@")[0];

  useEffect(() => {
    api.get("/stats/")
      .then((res) => setStats(res.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div style={{ padding: 32, color: "var(--muted)", fontWeight: 700 }}>Loading...</div>
    );
  }

  const statCards = [
    { label: "Folders", value: stats?.folders ?? "—", icon: "📁", color: "#60a5fa" },
    { label: "Documents", value: stats?.documents ?? "—", icon: "📄", color: "#a78bfa" },
    { label: "Uploads This Week", value: stats?.recent_uploads ?? "—", icon: "⬆️", color: "#86efac" },
    { label: "Reserved", value: stats?.reserved ?? "—", icon: "🔒", color: "#fbbf24" },
    { label: "Storage Used", value: stats?.storage_used ?? "—", icon: "💾", color: "#f472b6" },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>

      {/* Welcome banner */}
      <div className="card" style={{ maxWidth: "none", background: "linear-gradient(135deg, #1e3a5f 0%, #1e1b4b 100%)", border: "1px solid rgba(96,165,250,0.2)" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 22, fontWeight: 900 }}>
              Welcome back, {firstName}
            </h1>
            <p style={{ margin: "4px 0 0", color: "var(--muted)", fontWeight: 700 }}>
              {new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
            </p>
          </div>
          <span style={{
            padding: "4px 14px", borderRadius: 20, fontSize: 12, fontWeight: 900,
            background: role === "admin" ? "rgba(244,114,182,0.2)" : role === "manager" ? "rgba(251,191,36,0.2)" : "rgba(96,165,250,0.2)",
            color: role === "admin" ? "#f472b6" : role === "manager" ? "#fbbf24" : "#60a5fa",
            textTransform: "uppercase", letterSpacing: "0.08em",
          }}>
            {role}
          </span>
        </div>
      </div>

      {/* Stat cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12 }}>
        {statCards.map((s) => (
          <div key={s.label} className="card" style={{ maxWidth: "none", padding: "16px 20px" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
              <span style={{ fontSize: 20 }}>{s.icon}</span>
              <span style={{
                width: 8, height: 8, borderRadius: "50%", background: s.color, display: "block",
              }} />
            </div>
            <div style={{ fontSize: 28, fontWeight: 900, color: s.color }}>{s.value}</div>
            <div style={{ fontSize: 12, color: "var(--muted)", fontWeight: 800, marginTop: 2 }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Bottom two columns */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>

        {/* Recent documents */}
        <div className="card" style={{ maxWidth: "none" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
            <h2 style={{ margin: 0, fontSize: 15, fontWeight: 900 }}>Recent Documents</h2>
            <button
              className="btn"
              style={{ padding: "4px 10px", fontSize: 12 }}
              onClick={() => navigate("/documents")}
            >
              View all
            </button>
          </div>
          {!stats?.recent_docs?.length ? (
            <div style={{ color: "var(--muted)", fontWeight: 700, padding: "12px 0" }}>No documents yet.</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {stats.recent_docs.map((doc) => (
                <div key={doc.id} style={{
                  display: "flex", alignItems: "center", gap: 10,
                  padding: "8px 10px", borderRadius: 10,
                  background: "var(--panel-2)", border: "1px solid var(--border)",
                }}>
                  <span style={{ fontSize: 18, flexShrink: 0 }}>{fileIcon(doc.title)}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 800, fontSize: 13, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {doc.title}
                    </div>
                    <div style={{ fontSize: 11, color: "var(--muted)", fontWeight: 700 }}>
                      {doc.folder_name} · {CATEGORY_LABELS[doc.category] || doc.category}
                    </div>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 2, flexShrink: 0 }}>
                    {doc.is_reserved && (
                      <span style={{ fontSize: 10, fontWeight: 900, color: "#fbbf24", background: "rgba(251,191,36,0.15)", padding: "1px 6px", borderRadius: 4 }}>
                        RESERVED
                      </span>
                    )}
                    <span style={{ fontSize: 11, color: "var(--muted)", fontWeight: 700 }}>
                      {new Date(doc.uploaded_at).toLocaleDateString("en-GB", { day: "2-digit", month: "short" })}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent activity */}
        <div className="card" style={{ maxWidth: "none" }}>
          <h2 style={{ margin: "0 0 14px", fontSize: 15, fontWeight: 900 }}>Recent Activity</h2>
          {!stats?.recent_activity?.length ? (
            <div style={{ color: "var(--muted)", fontWeight: 700, padding: "12px 0" }}>No activity yet.</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {stats.recent_activity.map((a, i) => {
                const color = ACTION_COLORS[a.action] || "#a3b1c6";
                return (
                  <div key={i} style={{
                    display: "flex", alignItems: "flex-start", gap: 10,
                    padding: "8px 10px", borderRadius: 10,
                    background: "var(--panel-2)", border: "1px solid var(--border)",
                  }}>
                    <div style={{
                      width: 8, height: 8, borderRadius: "50%",
                      background: color, flexShrink: 0, marginTop: 5,
                    }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 800 }}>
                        {ACTION_LABELS[a.action] || a.action}
                      </div>
                      {role === "admin" && (
                        <div style={{ fontSize: 11, color: "var(--muted)", fontWeight: 700 }}>{a.user_email}</div>
                      )}
                    </div>
                    <div style={{ fontSize: 11, color: "var(--muted)", fontWeight: 700, flexShrink: 0 }}>
                      {new Date(a.timestamp).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}
                      {" · "}
                      {new Date(a.timestamp).toLocaleDateString("en-GB", { day: "2-digit", month: "short" })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

      </div>

      {/* Quick actions */}
      <div className="card" style={{ maxWidth: "none" }}>
        <h2 style={{ margin: "0 0 14px", fontSize: 15, fontWeight: 900 }}>Quick Actions</h2>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button className="btn primary" onClick={() => navigate("/new-folder")}>
            + New Folder
          </button>
          <button className="btn" onClick={() => navigate("/documents")}>
            Browse Documents
          </button>
          {(role === "manager" || role === "admin") && (
            <button className="btn" style={{ color: "#a78bfa", borderColor: "rgba(167,139,250,0.3)" }} onClick={() => navigate("/reports")}>
              View Reports
            </button>
          )}
          {role === "admin" && (
            <button className="btn" style={{ color: "#f472b6", borderColor: "rgba(244,114,182,0.3)" }} onClick={() => navigate("/admin")}>
              User Management
            </button>
          )}
        </div>
      </div>

    </div>
  );
}
