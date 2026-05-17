import { useEffect, useState } from "react";
import api from "../api/client";

const ROLE_COLORS = {
  admin:    { color: "#f472b6", bg: "rgba(244,114,182,0.15)" },
  manager:  { color: "#a78bfa", bg: "rgba(167,139,250,0.15)" },
  engineer: { color: "#60a5fa", bg: "rgba(96,165,250,0.15)" },
};

export default function AdminPanel() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Create user modal state
  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({ email: "", first_name: "", last_name: "", role: "engineer", password: "" });
  const [createError, setCreateError] = useState("");
  const [creating, setCreating] = useState(false);

  // Edit user modal state
  const [editUser, setEditUser] = useState(null);
  const [editRole, setEditRole] = useState("");
  const [editActive, setEditActive] = useState(true);
  const [editPw, setEditPw] = useState("");
  const [editError, setEditError] = useState("");
  const [saving, setSaving] = useState(false);

  const loadUsers = () => {
    setLoading(true);
    api.get("/admin/users/")
      .then((res) => setUsers(res.data))
      .catch(() => setError("Failed to load users."))
      .finally(() => setLoading(false));
  };

  useEffect(() => { loadUsers(); }, []);

  // ── Create ──────────────────────────────
  const handleCreate = async (e) => {
    e.preventDefault();
    setCreateError("");
    setCreating(true);
    try {
      const res = await api.post("/admin/users/", createForm);
      setUsers((prev) => [...prev, res.data]);
      setShowCreate(false);
      setCreateForm({ email: "", first_name: "", last_name: "", role: "engineer", password: "" });
    } catch (err) {
      setCreateError(err.response?.data?.error || "Failed to create user.");
    } finally {
      setCreating(false);
    }
  };

  // ── Edit ────────────────────────────────
  const openEdit = (u) => {
    setEditUser(u);
    setEditRole(u.role);
    setEditActive(u.is_active);
    setEditPw("");
    setEditError("");
  };

  const handleSaveEdit = async () => {
    setEditError("");
    setSaving(true);
    const body = { role: editRole, is_active: editActive };
    if (editPw.trim()) body.password = editPw.trim();
    try {
      const res = await api.patch(`/admin/users/${editUser.id}/`, body);
      setUsers((prev) => prev.map((u) => u.id === res.data.id ? res.data : u));
      setEditUser(null);
    } catch (err) {
      setEditError(err.response?.data?.error || "Failed to save changes.");
    } finally {
      setSaving(false);
    }
  };

  // ── Delete ──────────────────────────────
  const handleDelete = async (u) => {
    if (!window.confirm(`Permanently delete ${u.email}? This cannot be undone.`)) return;
    try {
      await api.delete(`/admin/users/${u.id}/`);
      setUsers((prev) => prev.filter((x) => x.id !== u.id));
    } catch (err) {
      alert(err.response?.data?.error || "Failed to delete user.");
    }
  };

  const initials = (u) => {
    const f = (u.first_name || "").charAt(0);
    const l = (u.last_name || "").charAt(0);
    return (f + l).toUpperCase() || u.email.charAt(0).toUpperCase();
  };

  return (
    <div>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 900 }}>User Management</h1>
          <p style={{ margin: "4px 0 0", color: "var(--muted)", fontWeight: 700, fontSize: 13 }}>
            {users.length} user{users.length !== 1 ? "s" : ""} in the system
          </p>
        </div>
        <button className="btn primary" onClick={() => setShowCreate(true)}>
          + Create User
        </button>
      </div>

      {error && <div style={{ color: "#ff8f8f", fontWeight: 700, marginBottom: 12 }}>{error}</div>}

      {/* Users table */}
      <div className="card" style={{ maxWidth: "none", padding: 0, overflow: "hidden" }}>
        {loading ? (
          <div style={{ padding: 32, textAlign: "center", color: "var(--muted)", fontWeight: 700 }}>Loading...</div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr>
                  {["User", "Email", "Role", "Status", "Joined", "Actions"].map((h) => (
                    <th key={h} style={thStyle}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const rc = ROLE_COLORS[u.role] || ROLE_COLORS.engineer;
                  return (
                    <tr key={u.id}>
                      <td style={tdStyle}>
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          <div style={{
                            width: 34, height: 34, borderRadius: "50%",
                            background: rc.bg, color: rc.color,
                            display: "grid", placeItems: "center",
                            fontWeight: 900, fontSize: 14, flexShrink: 0,
                          }}>
                            {initials(u)}
                          </div>
                          <span style={{ fontWeight: 800 }}>
                            {[u.first_name, u.last_name].filter(Boolean).join(" ") || "—"}
                          </span>
                        </div>
                      </td>
                      <td style={{ ...tdStyle, color: "var(--muted)", fontSize: 13 }}>{u.email}</td>
                      <td style={tdStyle}>
                        <span style={{
                          padding: "3px 10px", borderRadius: 6, fontSize: 12,
                          fontWeight: 800, background: rc.bg, color: rc.color,
                        }}>
                          {u.role.toUpperCase()}
                        </span>
                      </td>
                      <td style={tdStyle}>
                        <span style={{
                          padding: "3px 10px", borderRadius: 6, fontSize: 12, fontWeight: 800,
                          background: u.is_active ? "rgba(134,239,172,0.15)" : "rgba(255,100,100,0.12)",
                          color: u.is_active ? "#86efac" : "#ff8f8f",
                        }}>
                          {u.is_active ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td style={{ ...tdStyle, color: "var(--muted)", fontSize: 13 }}>
                        {u.date_joined ? new Date(u.date_joined).toLocaleDateString("en-GB", {
                          day: "2-digit", month: "short", year: "numeric",
                        }) : "—"}
                      </td>
                      <td style={{ ...tdStyle, textAlign: "right" }}>
                        <button
                          className="btn"
                          style={{ padding: "4px 10px", fontSize: 12, marginRight: 6 }}
                          onClick={() => openEdit(u)}
                        >
                          Edit
                        </button>
                        <button
                          className="btn"
                          style={{ padding: "4px 10px", fontSize: 12, color: "#ff8f8f", borderColor: "rgba(255,100,100,0.3)" }}
                          onClick={() => handleDelete(u)}
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── Create User Modal ── */}
      {showCreate && (
        <div style={overlay} onClick={() => setShowCreate(false)}>
          <div style={modal} onClick={(e) => e.stopPropagation()}>
            <h2 style={{ margin: "0 0 18px", fontWeight: 900 }}>Create User</h2>
            <form onSubmit={handleCreate} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <input className="input" placeholder="Email *" required type="email"
                value={createForm.email}
                onChange={(e) => setCreateForm((p) => ({ ...p, email: e.target.value }))} />
              <div style={{ display: "flex", gap: 10 }}>
                <input className="input" placeholder="First name" style={{ flex: 1 }}
                  value={createForm.first_name}
                  onChange={(e) => setCreateForm((p) => ({ ...p, first_name: e.target.value }))} />
                <input className="input" placeholder="Last name" style={{ flex: 1 }}
                  value={createForm.last_name}
                  onChange={(e) => setCreateForm((p) => ({ ...p, last_name: e.target.value }))} />
              </div>
              <select className="input"
                value={createForm.role}
                onChange={(e) => setCreateForm((p) => ({ ...p, role: e.target.value }))}>
                <option value="engineer">Engineer</option>
                <option value="manager">Manager</option>
                <option value="admin">Admin</option>
              </select>
              <input className="input" placeholder="Password *" type="password" required
                value={createForm.password}
                onChange={(e) => setCreateForm((p) => ({ ...p, password: e.target.value }))} />
              {createError && <div style={{ color: "#ff8f8f", fontWeight: 700, fontSize: 13 }}>{createError}</div>}
              <div style={{ display: "flex", gap: 10, marginTop: 4 }}>
                <button type="submit" className="btn primary" style={{ flex: 1 }} disabled={creating}>
                  {creating ? "Creating..." : "Create"}
                </button>
                <button type="button" className="btn" style={{ flex: 1 }} onClick={() => setShowCreate(false)}>
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Edit User Modal ── */}
      {editUser && (
        <div style={overlay} onClick={() => setEditUser(null)}>
          <div style={modal} onClick={(e) => e.stopPropagation()}>
            <h2 style={{ margin: "0 0 4px", fontWeight: 900 }}>Edit User</h2>
            <p style={{ margin: "0 0 18px", color: "var(--muted)", fontSize: 13, fontWeight: 700 }}>{editUser.email}</p>
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div>
                <label style={labelStyle}>Role</label>
                <select className="input" value={editRole} onChange={(e) => setEditRole(e.target.value)}>
                  <option value="engineer">Engineer</option>
                  <option value="manager">Manager</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <div>
                <label style={labelStyle}>Status</label>
                <select className="input" value={editActive ? "active" : "inactive"}
                  onChange={(e) => setEditActive(e.target.value === "active")}>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
              <div>
                <label style={labelStyle}>New Password (leave blank to keep current)</label>
                <input className="input" type="password" placeholder="New password..."
                  value={editPw} onChange={(e) => setEditPw(e.target.value)} />
              </div>
              {editError && <div style={{ color: "#ff8f8f", fontWeight: 700, fontSize: 13 }}>{editError}</div>}
              <div style={{ display: "flex", gap: 10, marginTop: 4 }}>
                <button className="btn primary" style={{ flex: 1 }} disabled={saving} onClick={handleSaveEdit}>
                  {saving ? "Saving..." : "Save Changes"}
                </button>
                <button className="btn" style={{ flex: 1 }} onClick={() => setEditUser(null)}>
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const thStyle = {
  textAlign: "left", padding: "10px 16px",
  fontSize: 12, fontWeight: 900, color: "var(--muted)",
  borderBottom: "1px solid var(--border)", background: "var(--panel-2)",
};
const tdStyle = {
  padding: "12px 16px", borderBottom: "1px solid var(--border)",
  fontWeight: 700, verticalAlign: "middle",
};
const overlay = {
  position: "fixed", inset: 0, background: "rgba(0,0,0,0.55)",
  display: "grid", placeItems: "center", zIndex: 1000,
};
const modal = {
  background: "var(--panel)", border: "1px solid var(--border)",
  borderRadius: 16, padding: 28, width: "100%", maxWidth: 440,
};
const labelStyle = {
  display: "block", fontSize: 12, fontWeight: 800,
  color: "var(--muted)", marginBottom: 6,
};
