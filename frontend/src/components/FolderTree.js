import { useState } from "react";
import PinModal from "./PinModal";

export default function FolderTree({ owned, shared, public: publicFolders = [], onSelect, selectedFolder }) {
  const [pendingFolder, setPendingFolder] = useState(null);
  const [unlockedIds, setUnlockedIds] = useState(new Set());

  const handleClick = (folder) => {
    if (folder.has_pin && !unlockedIds.has(folder.id)) {
      setPendingFolder(folder);
    } else {
      onSelect(folder);
    }
  };

  const handlePinSuccess = (folder) => {
    setUnlockedIds((prev) => new Set([...prev, folder.id]));
    setPendingFolder(null);
    onSelect(folder);
  };

  return (
    <>
      {pendingFolder && (
        <PinModal
          folder={pendingFolder}
          onSuccess={handlePinSuccess}
          onCancel={() => setPendingFolder(null)}
        />
      )}

      {/* My Folders */}
      <Section
        title="My Folders"
        folders={owned}
        selectedFolder={selectedFolder}
        unlockedIds={unlockedIds}
        onFolderClick={handleClick}
        emptyText="No folders yet. Create one to get started."
      />

      {/* Shared With Me */}
      {shared.length > 0 && (
        <Section
          title="Shared With Me"
          folders={shared}
          selectedFolder={selectedFolder}
          unlockedIds={unlockedIds}
          onFolderClick={handleClick}
        />
      )}

      {/* Public Folders */}
      {publicFolders.length > 0 && (
        <Section
          title="Public Folders"
          folders={publicFolders}
          selectedFolder={selectedFolder}
          unlockedIds={unlockedIds}
          onFolderClick={handleClick}
        />
      )}
    </>
  );
}

function Section({ title, folders, selectedFolder, unlockedIds, onFolderClick, emptyText }) {
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{
        fontSize: 11, fontWeight: 900, color: "var(--muted)",
        letterSpacing: "0.06em", padding: "4px 2px 8px",
        textTransform: "uppercase",
      }}>
        {title}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        {folders.map((folder) => (
          <FolderRow
            key={folder.id}
            folder={folder}
            isSelected={selectedFolder?.id === folder.id}
            isLocked={folder.has_pin && !unlockedIds.has(folder.id)}
            onClick={onFolderClick}
          />
        ))}

        {folders.length === 0 && emptyText && (
          <div style={{ color: "var(--muted)", fontSize: 13, padding: "4px 2px" }}>
            {emptyText}
          </div>
        )}
      </div>
    </div>
  );
}

function FolderRow({ folder, isSelected, isLocked, onClick }) {
  const perm = folder.permission; // 'owner' | 'edit' | 'view'

  return (
    <div
      onClick={() => onClick(folder)}
      style={{
        padding: "9px 12px",
        borderRadius: 10,
        cursor: "pointer",
        border: `1px solid ${isSelected ? "rgba(79,110,247,0.45)" : "var(--border)"}`,
        background: isSelected ? "rgba(79,110,247,0.18)" : "var(--panel-2)",
        fontWeight: 700,
        color: "var(--text)",
        display: "flex",
        alignItems: "center",
        gap: 8,
        transition: "background 0.15s, border-color 0.15s",
      }}
    >
      <span>{isLocked ? "🔒" : "📁"}</span>
      <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {folder.name}
      </span>

      {/* Permission badge for shared folders */}
      {perm && perm !== "owner" && (
        <span style={{
          fontSize: 10, fontWeight: 900,
          padding: "1px 6px", borderRadius: 4,
          color: perm === "edit" ? "#86efac" : "#60a5fa",
          background: perm === "edit" ? "#86efac22" : "#60a5fa22",
          flexShrink: 0,
        }}>
          {perm.toUpperCase()}
        </span>
      )}

      {/* Shared badge for owned folders with shares */}
      {perm === "owner" && folder.shares?.length > 0 && (
        <span style={{
          fontSize: 10, fontWeight: 900,
          padding: "1px 6px", borderRadius: 4,
          color: "#a78bfa", background: "#a78bfa22",
          flexShrink: 0,
        }}>
          SHARED
        </span>
      )}

      {isLocked && (
        <span style={{ fontSize: 10, color: "var(--muted)", fontWeight: 700, flexShrink: 0 }}>
          PIN
        </span>
      )}
    </div>
  );
}
