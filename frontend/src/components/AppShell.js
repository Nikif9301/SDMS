import { NavLink, useNavigate } from "react-router-dom";
import { useEffect, useState, useRef, useCallback } from "react";
import api from "../api/client";

function useDebounce(value, delay) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

const CATEGORY_LABELS = {
  design_spec: "Design Spec", report: "Report", contract: "Contract",
  policy: "Policy", manual: "Manual", other: "Other",
};

export default function AppShell({ children }) {
  const linkClass = ({ isActive }) => `nav-item${isActive ? " active" : ""}`;
  const [user, setUser] = useState(null);
  const navigate = useNavigate();

  // Search state
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState(null);
  const [searching, setSearching] = useState(false);
  const debouncedQuery = useDebounce(query, 300);
  const searchRef = useRef(null);

  useEffect(() => {
    api.get("/me/")
      .then((res) => {
        setUser(res.data);
        localStorage.setItem("user_role", res.data.role);
        localStorage.setItem("user_email", res.data.email);
      })
      .catch(() => setUser(null));
  }, []);

  // Run search when debounced query changes
  useEffect(() => {
    if (debouncedQuery.length < 2) {
      setSearchResults(null);
      return;
    }
    setSearching(true);
    api.get(`/search/?q=${encodeURIComponent(debouncedQuery)}`)
      .then((res) => setSearchResults(res.data))
      .catch(() => setSearchResults(null))
      .finally(() => setSearching(false));
  }, [debouncedQuery]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handler = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setSearchResults(null);
        setQuery("");
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const handleResultClick = useCallback((type, item) => {
    setQuery("");
    setSearchResults(null);
    if (type === "folder") {
      navigate("/documents", { state: { openFolderId: item.id } });
    } else {
      navigate("/documents", { state: { openFolderId: item.folder_id, highlightDocId: item.id } });
    }
  }, [navigate]);

  const isManager = user?.role === "manager" || user?.role === "admin";
  const isAdmin = user?.role === "admin";

  const handleLogout = async () => {
    try { await api.post("/auth/logout/"); } catch (_) {}
    localStorage.clear();
    navigate("/login", { replace: true });
  };

  const totalResults = (searchResults?.documents?.length || 0) + (searchResults?.folders?.length || 0);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand-row">
          <div className="brand-left">
            <div className="brand-logo" />
            <div className="brand-title">FilePilot</div>
          </div>
        </div>

        {/* Global Search */}
        <div ref={searchRef} style={{ position: "relative", margin: "8px 0 12px" }}>
          <div style={{ position: "relative" }}>
            <span style={{
              position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)",
              fontSize: 14, pointerEvents: "none", opacity: 0.5,
            }}>🔍</span>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search everything..."
              style={{
                width: "100%", padding: "8px 10px 8px 32px",
                borderRadius: 10, border: "1px solid var(--border)",
                background: "var(--panel-2)", color: "var(--text)",
                fontSize: 13, fontWeight: 700, outline: "none",
                boxSizing: "border-box",
              }}
            />
            {searching && (
              <span style={{
                position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)",
                fontSize: 11, color: "var(--muted)",
              }}>...</span>
            )}
          </div>

          {/* Results dropdown */}
          {searchResults && query.length >= 2 && (
            <div style={{
              position: "absolute", top: "calc(100% + 4px)", left: 0, right: 0,
              background: "var(--panel)", border: "1px solid var(--border)",
              borderRadius: 12, zIndex: 200, maxHeight: 360, overflowY: "auto",
              boxShadow: "0 8px 32px rgba(0,0,0,0.4)",
            }}>
              {totalResults === 0 ? (
                <div style={{ padding: "14px 14px", color: "var(--muted)", fontWeight: 700, fontSize: 13 }}>
                  No results for "{query}"
                </div>
              ) : (
                <>
                  {searchResults.folders.length > 0 && (
                    <>
                      <div style={{ padding: "8px 14px 4px", fontSize: 11, fontWeight: 900, color: "var(--muted)", textTransform: "uppercase" }}>
                        Folders
                      </div>
                      {searchResults.folders.map((f) => (
                        <button
                          key={f.id}
                          onClick={() => handleResultClick("folder", f)}
                          style={{
                            display: "flex", alignItems: "center", gap: 10,
                            width: "100%", padding: "9px 14px",
                            background: "transparent", border: 0, cursor: "pointer",
                            textAlign: "left", color: "var(--text)",
                          }}
                          onMouseEnter={(e) => e.currentTarget.style.background = "var(--panel-2)"}
                          onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
                        >
                          <span style={{ fontSize: 16 }}>{f.has_pin ? "🔒" : "📁"}</span>
                          <span style={{ fontWeight: 800, fontSize: 13 }}>{f.name}</span>
                        </button>
                      ))}
                    </>
                  )}

                  {searchResults.documents.length > 0 && (
                    <>
                      <div style={{ padding: "8px 14px 4px", fontSize: 11, fontWeight: 900, color: "var(--muted)", textTransform: "uppercase", borderTop: searchResults.folders.length ? "1px solid var(--border)" : "none" }}>
                        Documents
                      </div>
                      {searchResults.documents.map((d) => (
                        <button
                          key={d.id}
                          onClick={() => handleResultClick("doc", d)}
                          style={{
                            display: "flex", alignItems: "center", gap: 10,
                            width: "100%", padding: "9px 14px",
                            background: "transparent", border: 0, cursor: "pointer",
                            textAlign: "left", color: "var(--text)",
                          }}
                          onMouseEnter={(e) => e.currentTarget.style.background = "var(--panel-2)"}
                          onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
                        >
                          <span style={{ fontSize: 16 }}>📄</span>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontWeight: 800, fontSize: 13, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                              {d.title}
                            </div>
                            <div style={{ fontSize: 11, color: "var(--muted)", fontWeight: 700 }}>
                              {d.folder_name} · {CATEGORY_LABELS[d.category] || d.category}
                            </div>
                          </div>
                          {d.is_reserved && (
                            <span style={{ fontSize: 10, color: "#fbbf24", fontWeight: 900 }}>🔒</span>
                          )}
                        </button>
                      ))}
                    </>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        <div className="sidebar-section-title">Menu</div>

        <nav className="nav">
          <NavLink to="/" end className={linkClass}>
            <span className="icon">📊</span> Dashboard
          </NavLink>

          <NavLink to="/documents" className={linkClass}>
            <span className="icon">📁</span> My Folders
          </NavLink>

          <NavLink to="/new-folder" className={linkClass}>
            <span className="icon">➕</span> New Folder
          </NavLink>

          {isManager && (
            <>
              <div className="sidebar-section-title" style={{ marginTop: 10 }}>
                Management
              </div>
              <NavLink to="/reports" className={linkClass}>
                <span className="icon">📋</span> Activity Reports
              </NavLink>
            </>
          )}

          {isAdmin && (
            <>
              <div className="sidebar-section-title" style={{ marginTop: 10 }}>
                Administration
              </div>
              <NavLink to="/admin" className={linkClass}>
                <span className="icon">🛡️</span> User Management
              </NavLink>
            </>
          )}

          <div className="sidebar-section-title" style={{ marginTop: 10 }}>
            Account
          </div>

          <NavLink to="/settings" className={linkClass}>
            <span className="icon">⚙️</span> Settings
          </NavLink>

          {user && (
            <div style={{
              padding: "10px 12px", borderRadius: 12,
              border: "1px solid var(--border)", background: "var(--panel-2)", marginBottom: 6,
            }}>
              <div style={{ fontWeight: 900, fontSize: 14 }}>
                {user.first_name ? `${user.first_name} ${user.last_name}`.trim() : user.email}
              </div>
              <div style={{ fontSize: 12, color: "var(--muted)", fontWeight: 700, marginTop: 2 }}>
                {user.email}
              </div>
              <div style={{
                fontSize: 11, fontWeight: 900, marginTop: 4,
                color: isAdmin ? "#f472b6" : isManager ? "#fbbf24" : "#60a5fa",
                textTransform: "uppercase", letterSpacing: "0.05em",
              }}>
                {user.role}
              </div>
            </div>
          )}

          <button
            onClick={handleLogout}
            className="nav-item"
            style={{ width: "100%", textAlign: "left", cursor: "pointer", background: "transparent", border: 0 }}
          >
            <span className="icon">🚪</span> Logout
          </button>
        </nav>
      </aside>

      <main className="main">
        <header className="topbar">
          <div className="user">
            <span style={{ fontSize: 13 }}>{user?.email || ""}</span>
            <div className="avatar">
              {(user?.first_name?.[0] || user?.email?.[0] || "U").toUpperCase()}
            </div>
          </div>
        </header>
        <div className="page">{children}</div>
      </main>
    </div>
  );
}
