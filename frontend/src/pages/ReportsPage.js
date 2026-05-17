import { useEffect, useState } from "react";
import api from "../api/client";

const ACTION_LABELS = {
  login: "Login",
  login_failed: "Failed Login",
  logout: "Logout",
  register: "Registration",
  mfa_request: "MFA Request",
  mfa_verified: "MFA Verified",
  mfa_failed: "MFA Failed",
  upload: "Upload",
  download: "Download",
  delete_doc: "Delete Document",
  create_folder: "Create Folder",
  delete_folder: "Delete Folder",
  reserve: "Reserve",
  release: "Release",
  search: "Search",
  rate_limited: "Rate Limited",
};

export default function ReportsPage() {
  const [overview, setOverview] = useState(null);
  const [logs, setLogs] = useState([]);
  const [filterAction, setFilterAction] = useState("");
  const [filterUser, setFilterUser] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);

  const handleExportCSV = async () => {
    setExporting(true);
    try {
      const params = new URLSearchParams();
      if (filterAction) params.set("action", filterAction);
      if (filterUser) params.set("user", filterUser);
      const token = localStorage.getItem("access");
      const res = await fetch(
        `http://localhost:8000/api/reports/audit-logs/export/?${params}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!res.ok) throw new Error("Export failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const cd = res.headers.get("content-disposition") || "";
      const match = cd.match(/filename="?([^"]+)"?/);
      a.download = match ? match[1] : "audit_log.csv";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      setError("CSV export failed.");
    } finally {
      setExporting(false);
    }
  };

  useEffect(() => {
    api.get("/reports/activity/")
      .then((res) => setOverview(res.data))
      .catch(() => setError("Failed to load activity report."));
  }, []);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams({ page });
    if (filterAction) params.set("action", filterAction);
    if (filterUser) params.set("user", filterUser);

    api.get(`/reports/audit-logs/?${params}`)
      .then((res) => {
        setLogs(res.data.results);
        setTotal(res.data.count);
      })
      .catch(() => setError("Failed to load audit logs."))
      .finally(() => setLoading(false));
  }, [page, filterAction, filterUser]);

  const pageSize = 50;
  const totalPages = Math.ceil(total / pageSize);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {error && <div style={{ color: "#ff8f8f", fontWeight: 700 }}>{error}</div>}

      {/* ── Overview cards ─────────────────────────────────────── */}
      {overview && (
        <div className="card" style={{ maxWidth: "none" }}>
          <h2 style={{ marginBottom: 14 }}>System Overview</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12, marginBottom: 20 }}>
            <StatCard title="Active Users" value={overview.totals.users} />
            <StatCard title="Total Documents" value={overview.totals.documents} />
            <StatCard title="Total Folders" value={overview.totals.folders} />
          </div>

          <h3 style={{ margin: "0 0 10px", fontSize: 14, color: "var(--muted)" }}>
            7-DAY ACTIVITY
          </h3>
          <div style={{ overflowX: "auto" }}>
            <table style={tableStyle}>
              <thead>
                <tr>
                  <th style={thStyle}>Date</th>
                  <th style={thStyle}>Uploads</th>
                  <th style={thStyle}>Downloads</th>
                </tr>
              </thead>
              <tbody>
                {overview.daily_activity.map((day) => (
                  <tr key={day.date}>
                    <td style={tdStyle}>{day.date}</td>
                    <td style={tdStyle}>{day.uploads}</td>
                    <td style={tdStyle}>{day.downloads}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Audit log ──────────────────────────────────────────── */}
      <div className="card" style={{ maxWidth: "none" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14, flexWrap: "wrap", gap: 10 }}>
          <h2 style={{ margin: 0 }}>Audit Log</h2>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <select
              className="input"
              style={{ width: "auto", padding: "8px 12px" }}
              value={filterAction}
              onChange={(e) => { setFilterAction(e.target.value); setPage(1); }}
            >
              <option value="">All actions</option>
              {Object.entries(ACTION_LABELS).map(([val, label]) => (
                <option key={val} value={val}>{label}</option>
              ))}
            </select>
            <input
              className="input"
              style={{ width: 200, padding: "8px 12px" }}
              placeholder="Filter by email..."
              value={filterUser}
              onChange={(e) => { setFilterUser(e.target.value); setPage(1); }}
            />
            <button
              className="btn"
              style={{ padding: "8px 14px", color: "#86efac", borderColor: "rgba(134,239,172,0.3)", whiteSpace: "nowrap" }}
              onClick={handleExportCSV}
              disabled={exporting}
            >
              {exporting ? "Exporting..." : "Export CSV"}
            </button>
          </div>
        </div>

        <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 10, fontWeight: 700 }}>
          {total} entries (last 90 days)
        </div>

        {loading ? (
          <div style={{ color: "var(--muted)", padding: "20px 0" }}>Loading...</div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={tableStyle}>
              <thead>
                <tr>
                  <th style={thStyle}>Timestamp</th>
                  <th style={thStyle}>User</th>
                  <th style={thStyle}>Action</th>
                  <th style={thStyle}>IP Address</th>
                  <th style={thStyle}>Details</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id}>
                    <td style={{ ...tdStyle, fontSize: 12, color: "var(--muted)" }}>
                      {new Date(log.timestamp).toLocaleString("en-GB")}
                    </td>
                    <td style={tdStyle}>{log.user_email || "—"}</td>
                    <td style={tdStyle}>
                      <span style={{
                        padding: "2px 8px",
                        borderRadius: 6,
                        fontSize: 12,
                        fontWeight: 800,
                        background: actionColor(log.action) + "22",
                        color: actionColor(log.action),
                      }}>
                        {ACTION_LABELS[log.action] || log.action}
                      </span>
                    </td>
                    <td style={{ ...tdStyle, fontSize: 12 }}>{log.ip_address || "—"}</td>
                    <td style={{ ...tdStyle, fontSize: 12, color: "var(--muted)" }}>
                      {Object.keys(log.details).length
                        ? JSON.stringify(log.details)
                        : "—"}
                    </td>
                  </tr>
                ))}
                {logs.length === 0 && (
                  <tr>
                    <td colSpan={5} style={{ ...tdStyle, textAlign: "center", color: "var(--muted)" }}>
                      No log entries found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 14 }}>
            <button
              className="btn"
              disabled={page === 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous
            </button>
            <span style={{ padding: "10px 14px", color: "var(--muted)", fontWeight: 700 }}>
              {page} / {totalPages}
            </span>
            <button
              className="btn"
              disabled={page === totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function StatCard({ title, value }) {
  return (
    <div style={{
      background: "var(--panel-2)",
      border: "1px solid var(--border)",
      borderRadius: "var(--radius)",
      padding: "14px 18px",
    }}>
      <div style={{ fontSize: 12, color: "var(--muted)", fontWeight: 900 }}>{title}</div>
      <div style={{ fontSize: 26, fontWeight: 900, marginTop: 4 }}>{value}</div>
    </div>
  );
}

function actionColor(action) {
  if (["login_failed", "mfa_failed", "rate_limited"].includes(action)) return "#f87171";
  if (["login", "mfa_verified", "register"].includes(action)) return "#86efac";
  if (["upload"].includes(action)) return "#60a5fa";
  if (["download"].includes(action)) return "#a78bfa";
  if (["delete_doc", "delete_folder"].includes(action)) return "#fb923c";
  if (["reserve"].includes(action)) return "#fbbf24";
  return "#a3b1c6";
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
