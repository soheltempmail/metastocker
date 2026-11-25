
import { useState, useCallback, useMemo, useEffect } from "react";
import { CheckSquare, Square, Copy, Tag, Type, Trash2, X } from "lucide-react";

import type { FileWithMetadata } from "@/lib/types";
import { albumRepository, fileRepository, opfs } from "@/lib/storage";

type SelectionAction =
  | "select-all"
  | "select-incomplete"
  | "invert"
  | "deselect-all";

interface BulkActionsBarProps {
  files: FileWithMetadata[];
  selectedIds?: Set<string>;
  onSelectionChange?: (selectedIds: Set<string>) => void;
  albumName: string;
}

function useBulkSelection(
  files: FileWithMetadata[],
  externalSelectedIds?: Set<string>
) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => {
    if (externalSelectedIds && externalSelectedIds.size > 0) {
      return new Set(externalSelectedIds);
    }
    return new Set();
  });

  const toggleSelection = useCallback((id: string, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  const toggleAll = useCallback((check: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      files.forEach((file) => {
        if (check) next.add(file.id);
        else next.delete(file.id);
      });
      return next;
    });
  }, [files]);

  const toggleIncomplete = useCallback(() => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      files.forEach((file) => {
        const hasTitle = file.title && file.title.trim().length > 0;
        const hasDesc = file.description && file.description.trim().length > 0;
        const hasKeywords = file.keywords && file.keywords.trim().length > 0;
        const isIncomplete = !(hasTitle && hasDesc && hasKeywords);
        if (isIncomplete) next.add(file.id);
        else next.delete(file.id);
      });
      return next;
    });
  }, [files]);

  const invertSelection = useCallback(() => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      files.forEach((file) => {
        if (next.has(file.id)) next.delete(file.id);
        else next.add(file.id);
      });
      return next;
    });
  }, [files]);

  const deselectAll = useCallback(() => setSelectedIds(new Set()), []);
  const selectAll = useCallback(() => setSelectedIds(new Set(files.map((f) => f.id))), [files]);

  return {
    selectedIds,
    toggleSelection,
    toggleAll,
    toggleIncomplete,
    invertSelection,
    deselectAll,
    selectAll,
  };
}

function getMetadataStatus(
  title: string,
  description: string | undefined,
  keywords: string | undefined
): "empty" | "partial" | "complete" {
  const hasTitle = title && title.trim().length > 0;
  const hasDescription = description && description.trim().length > 0;
  const hasKeywords = keywords && keywords.trim().length > 0;
  if (!hasTitle && !hasDescription && !hasKeywords) return "empty";
  if (!hasTitle || !hasDescription || !hasKeywords) return "partial";
  return "complete";
}

export function BulkActionsBar({
  files,
  selectedIds,
  onSelectionChange,
  albumName,
}: BulkActionsBarProps) {
  const {
    selectedIds: internalSelectedIds,
    toggleSelection,
    toggleAll,
    toggleIncomplete,
    invertSelection,
    deselectAll,
    selectAll,
  } = useBulkSelection(files, selectedIds ?? undefined);

  useEffect(() => {
    onSelectionChange?.(internalSelectedIds);
  }, [internalSelectedIds, onSelectionChange]);

  const selectedCount = internalSelectedIds.size;

  const [copySuccess, setCopySuccess] = useState(false);
  const [batchCopyType, setBatchCopyType] = useState<"titles" | "descriptions" | "keywords">("titles");

  const selectedFiles = useMemo(
    () => files.filter((file) => internalSelectedIds.has(file.id)),
    [internalSelectedIds, files]
  );

  const handleBatchCopy = useCallback(() => {
    if (selectedFiles.length === 0) return;
    let text = "";
    switch (batchCopyType) {
      case "titles":
        text = selectedFiles
          .map((f) => f.title || "")
          .filter((t) => t.length > 0)
          .join("\n");
        break;
      case "descriptions":
        text = selectedFiles
          .map((f) => f.description || "")
          .filter((t) => t.length > 0)
          .join("\n");
        break;
      case "keywords":
        text = selectedFiles
          .map((f) => f.keywords || "")
          .filter((t) => t.length > 0)
          .join("\n");
        break;
    }
    if (text) {
      navigator.clipboard.writeText(text).then(
        () => setCopySuccess(true),
        () => setCopySuccess(false)
      );
    }
  }, [selectedFiles, batchCopyType]);

  const handleBatchDelete = useCallback(() => {
    if (selectedFiles.length === 0) return;
    if (!window.confirm(`Delete ${selectedFiles.length} selected files?`)) return;
    selectedFiles.forEach((file) => {
      fileRepository.delete(file.id).catch(() => {});
      opfs.deleteOriginal(albumName, file.id).catch(() => {});
    });
    deselectAll();
    onSelectionChange?.(new Set());
  }, [selectedFiles, albumName, deselectAll, onSelectionChange]);

  const barStyle = useMemo(() => {
    if (selectedCount > 0) {
      return {
        position: "fixed" as const,
        bottom: 0 as const,
        left: "50%" as const,
        transform: "translateX(-50%)" as const,
        zIndex: 50,
        backgroundColor: "dark:bg-[#0f172a]/90",
        WebkitBackgroundClip: "border-box" as const,
        backgroundClip: "border-box" as const,
        backdropFilter: "blur-xl" as const,
        border: "1px solid white/10" as const,
        boxShadow: "0 2px 8px 0 rgba(0,0,0,0.2)" as const,
        borderRadius: "2xl" as const,
      };
    }
    return { display: "none" as const };
  }, [selectedCount]);

  const badges = selectedCount > 0 ? `${selectedCount} of ${files.length} selected` : null;

  return (
    <div style={barStyle}>
      {badges && (
        <div className="mb-3 flex items-center justify-center text-[11px] font-medium text-slate-300">
          {badges}
        </div>
      )}

      <div className="flex flex-col gap-1.5 w-full max-w-md mx-auto">
        <div className="grid grid-cols-2 gap-1">
          <button
            onClick={() => toggleAll(true)}
            className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[10px] font-semibold text-slate-300 hover:bg-white/10 transition-colors"
            title="Select All"
          >
            <Square className="w-3.5 h-3.5 shrink-0" />
            <span>All</span>
          </button>

          <button
            onClick={() => toggleIncomplete()}
            className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[10px] font-semibold text-slate-300 hover:bg-white/10 transition-colors"
            title="Select Incomplete"
          >
            <Tag className="w-3.5 h-3.5 shrink-0" />
            <span>Incomplete</span>
          </button>

          <button
            onClick={() => invertSelection()}
            className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[10px] font-semibold text-slate-300 hover:bg-white/10 transition-colors"
            title="Invert Selection"
          >
            <Type className="w-3.5 h-3.5 shrink-0" />
            <span>Invert</span>
          </button>

          <button
            onClick={() => deselectAll()}
            className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[10px] font-semibold text-slate-300 hover:bg-white/10 transition-colors"
            title="Deselect All"
          >
            <X className="w-3.5 h-3.5 shrink-0" />
            <span>Clear</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1 mt-2">
          <button
            onClick={() => setBatchCopyType("titles")}
            className="copy-btn rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[10px] font-semibold text-slate-300 hover:bg-white/10 transition-colors"
            title="Copy Titles"
            disabled={selectedCount === 0}
          >
            <Copy className="w-3.5 h-3.5 shrink-0" />
            <span>Copy</span>
          </button>

          <button
            onClick={() => setBatchCopyType("descriptions")}
            className="copy-btn rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[10px] font-semibold text-slate-300 hover:bg-white/10 transition-colors"
            title="Copy Descriptions"
            disabled={selectedCount === 0}
          >
            <Copy className="w-3.5 h-3.5 shrink-0" />
            <span>Copy</span>
          </button>

          <button
            onClick={() => setBatchCopyType("keywords")}
            className="copy-btn rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[10px] font-semibold text-slate-300 hover:bg-white/10 transition-colors"
            title="Copy Keywords"
            disabled={selectedCount === 0}
          >
            <Copy className="w-3.5 h-3.5 shrink-0" />
            <span>Copy</span>
          </button>

          <button
            onClick={() => handleBatchDelete()}
            className="delete-btn rounded-lg border border-rose-400/20 bg-rose-500/15 px-2.5 py-1.5 text-[10px] font-semibold text-rose-300 hover:bg-rose-500/25 transition-colors"
            title="Delete Selected"
            disabled={selectedCount === 0}
          >
            <Trash2 className="w-3.5 h-3.5 shrink-0" />
            <span>Delete</span>
          </button>
        </div>

        {copySuccess && (
          <div className="mt-1 text-[10px] font-medium text-emerald-400 text-center">
            Copied to clipboard
          </div>
        )}
      </div>
    </div>
  );
}