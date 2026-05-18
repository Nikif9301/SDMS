import { useEffect, useState, useCallback } from "react";
import FolderTree from "../components/FolderTree";
import DocumentTable from "../components/DocumentTable";
import UploadModal from "../components/UploadModal";
import ShareModal from "../components/ShareModal";
import api from "../api/client";

const CATEGORIES = [
  { value: "", label: "All categories" },
  { value: "design_spec", label: "Design Specification" },
  { value: "report", label: "Report" },
  { value: "contract", label: "Contract" },
  { value: "policy", label: "Policy" },
  { value: "manual", label: "Manual" },
  { value: "other", label: "Other" },
];

export default function DocumentsPage() {
  const [owned, setOwned] = useState([]);
  const [shared, setShared] = useState([]);
  const [publicFolders, setPublicFolders] = useState([]);
  const [selectedFolder, setSelectedFolder] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [showUpload, setShowUpload] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [error, setError] = useState("");
  const [selectedDocs, setSelectedDocs] = useState([]);
  const [bulkDownloading, setBulkDownloading] = useState(false);

  // The permission of the currently selected folder
  const permission = selectedFolder?.permission ?? null; // 'owner' | 'edit' | 'view'
  const canEdit = permission === "owner" || permission === "edit";
  const isOwner = permission === "owner";

  const loadFolders = useCallback(() => {
    api.get("/folders/")
      .then((res) => {
        setOwned(res.data.owned);
        setShared(res.data.shared);
        setPublicFolders(res.data.public || []);
        // Keep selectedFolder in sync if it was updated (e.g. after sharing)
        setSelectedFolder((prev) => {
          if (!prev) return prev;
          const updated =
            res.data.owned.find((f) => f.id === prev.id) ||
            res.data.shared.find((f) => f.id === prev.id) ||
            (res.data.public || []).find((f) => f.id === prev.id);
          return updated || prev;
        });
      })
      .catch(() => setError("Failed to load folders."));
  }, []);

  useEffect(() => { loadFolders(); }, [loadFolders]);

  const fetchDocs = useCallback(() => {
    if (!selectedFolder) { setDocuments([]); return; }
    setLoadingDocs(true);
    const params = new URLSearchParams({ folder: selectedFolder.id });
    if (search) params.set("search", search);
    if (category) params.set("category", category);

    api.get(`/documents/?${params}`)
      .then((res) => setDocuments(res.data))
      .catch(() => setError("Failed to load documents."))
      .finally(() => setLoadingDocs(false));
  }, [selectedFolder, search, category]);

  useEffect(() => { fetchDocs(); }, [fetchDocs]);

  // Clear selection when folder changes
  useEffect(() => { setSelectedDocs([]); }, [selectedFolder]);

  const handleUploaded = (doc) => setDocuments((prev) => [doc, ...prev]);
  const handleVersionUploaded = (updated) => {
    setDocuments((prev) => prev.map((d) => d.id === updated.id ? { ...d, version: updated.version, title: updated.title } : d));
  };
  const handleDeleted = (id) => {
    setDocuments((prev) => prev.filter((d) => d.id !== id));
    setSelectedDocs((prev) => prev.filter((x) => x !== id));
  };

  const handleBulkDownload = async () => {
    if (!selectedDocs.length) return;
    setBulkDownloading(true);
    try {
      const token = localStorage.getItem("access");
      const res = await fetch("http://localhost:8000/api/documents/bulk-download/", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ ids: selectedDocs }),
      });
      if (!res.ok) throw new Error("Bulk download failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const cd = res.headers.get("content-disposition") || "";
      const match = cd.match(/filename="?([^"]+)"?/);
      a.download = match ? match[1] : "documents.zip";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      setError("Bulk download failed.");
    } finally {
      setBulkDownloading(false);
    }
  };
  const handleReserve = async (doc) => {
    try {
      const res = await api.post(`/documents/${doc.id}/reserve/`);
      setDocuments((prev) => prev.map((d) => d.id === doc.id ? res.data : d));
    } catch (err) { alert(err.response?.data?.error || "Failed to reserve."); }
  };
  const handleRelease = async (doc) => {
    try {
      const res = await api.post(`/documents/${doc.id}/release/`);
      setDocuments((prev) => prev.map((d) => d.id === doc.id ? res.data : d));
    } catch (err) { alert(err.response?.data?.error || "Failed to release."); }
  };

  return (
    <>
      {showUpload && selectedFolder && (
        <UploadModal
          folder={selectedFolder}
          onClose={() => setShowUpload(false)}
          onUploaded={handleUploaded}
        />
      )}
      {showShare && selectedFolder && (
        <ShareModal
          folder={selectedFolder}
          onClose={() => { setShowShare(false); loadFolders(); }}
        />
      )}

      <div style={{ display: "grid", gridTemplateColumns: "280px 1fr", gap: 16 }}>
        {/* Folder sidebar */}
        <div className="card" style={{ maxWidth: "none" }}>
          <h2 style={{ marginBottom: 4 }}>Folders</h2>
          <p style={{ marginTop: 0, color: "var(--muted)", fontWeight: 700 }}>
            Select a folder to view its documents.
          </p>
          {error && <div style={{ marginBottom: 10, color: "#ff8f8f", fontWeight: 700 }}>{error}</div>}
          <FolderTree
            owned={owned}
            shared={shared}
            public={publicFolders}
            onSelect={setSelectedFolder}
            selectedFolder={selectedFolder}
          />
        </div>

        {/* Document panel */}
        <div className="card" style={{ maxWidth: "none" }}>
          {/* Header row */}
          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 14, flexWrap: "wrap", gap: 10 }}>
            <div>
              <h2 style={{ margin: 0 }}>
                {selectedFolder ? selectedFolder.name : "Documents"}
              </h2>
              <div style={{ fontSize: 12, color: "var(--muted)", fontWeight: 700, marginTop: 4 }}>
                {selectedFolder
                  ? `${documents.length} document${documents.length !== 1 ? "s" : ""}${!isOwner ? ` · ${permission} access` : ""}`
                  : "Select a folder to see its documents"}
              </div>
            </div>

            {selectedFolder && (
              <div style={{ display: "flex", gap: 8 }}>
                {selectedDocs.length > 0 && (
                  <button
                    className="btn"
                    style={{ color: "#a78bfa", borderColor: "rgba(167,139,250,0.3)" }}
                    onClick={handleBulkDownload}
                    disabled={bulkDownloading}
                  >
                    {bulkDownloading ? "Zipping..." : `Download ${selectedDocs.length} file${selectedDocs.length !== 1 ? "s" : ""}`}
                  </button>
                )}
                {isOwner && (
                  <button className="btn" onClick={() => setShowShare(true)}>
                    Share
                  </button>
                )}
                {canEdit && (
                  <button className="btn primary" onClick={() => setShowUpload(true)}>
                    Upload
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Search + filter */}
          {selectedFolder && (
            <div style={{ display: "flex", gap: 10, marginBottom: 14, flexWrap: "wrap" }}>
              <input
                className="input"
                style={{ flex: 1, minWidth: 180, padding: "8px 12px" }}
                placeholder="Search documents..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <select
                className="input"
                style={{ width: "auto", padding: "8px 12px" }}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </div>
          )}

          {loadingDocs ? (
            <div style={{ color: "var(--muted)", fontWeight: 700, padding: "20px 0" }}>Loading...</div>
          ) : !selectedFolder ? (
            <div style={{ color: "var(--muted)", fontWeight: 700, padding: "32px 0", textAlign: "center" }}>
              No folder selected.
            </div>
          ) : (
            <DocumentTable
              documents={documents}
              permission={permission}
              selected={selectedDocs}
              onSelectChange={setSelectedDocs}
              onDeleted={handleDeleted}
              onReserve={handleReserve}
              onRelease={handleRelease}
              onVersionUploaded={handleVersionUploaded}
            />
          )}
        </div>
      </div>
    </>
  );
}
