import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ToastContainer } from "@/components/Toast";
import { useToast } from "@/lib/hooks/useToast";
import { albumRepository, fileRepository, opfs } from "@/lib/storage";
import type { Album, GeneratorSettings, StoredFile } from "@/lib/types";
import { Folder, Trash2, ArrowUpRight, Plus, Images, X, FolderPlus } from "lucide-react";

interface AlbumWithPreviews extends Album {
    previews?: string[];
}

const DEFAULT_SETTINGS: GeneratorSettings = {
    useMetadataContext: false,
    useMultiFrames: false,
    use4FrameGrid: false,
    singleWordKeywords: true,
    titleLimit: 100,
    descriptionLimit: 100,
    keywordsLimit: 50,
};

function getNextUntitledName(existingAlbums: { name: string }[]): string {
    const names = new Set(existingAlbums.map((a) => a.name.trim().toLowerCase()));
    if (!names.has("untitled")) {
        return "Untitled";
    }
    let counter = 1;
    while (names.has(`untitled ${counter}`)) {
        counter++;
    }
    return `Untitled ${counter}`;
}

export default function AlbumsPage() {
    const navigate = useNavigate();
    const { toasts, addToast, removeToast } = useToast();

    const [albums, setAlbums] = useState<AlbumWithPreviews[]>([]);
    const [loading, setLoading] = useState(true);
    const [busyAlbum, setBusyAlbum] = useState<string | null>(null);

    // Modal state for creating new album
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [createAlbumName, setCreateAlbumName] = useState("");
    const inputRef = useRef<HTMLInputElement>(null);

    const loadAlbums = useCallback(async () => {
        try {
            const storedAlbums = await albumRepository.getAll();
            const reconciled: AlbumWithPreviews[] = await Promise.all(
                storedAlbums.map(async (album) => {
                    try {
                        const files: StoredFile[] = await fileRepository.getByAlbum(album.name);
                        const fileCount = files.length;
                        const completedCount = Math.min(album.completedCount ?? 0, fileCount);
                        if (fileCount !== album.fileCount || completedCount !== album.completedCount) {
                            await albumRepository.update(album.name, { fileCount, completedCount });
                        }

                        // Collect preview images from the first few files
                        const previews: string[] = [];
                        for (const file of files) {
                            if (previews.length >= 4) break;
                            if (file.preview && !file.preview.startsWith("blob:")) {
                                previews.push(file.preview);
                            }
                        }

                        return { ...album, fileCount, completedCount, previews };
                    } catch (error) {
                        console.error(`Could not read files for album "${album.name}":`, error);
                        return album;
                    }
                })
            );
            setAlbums(reconciled.sort((a, b) => b.updated - a.updated));
        } catch (error) {
            console.error("Failed to load albums:", error);
            addToast("Failed to load folders", "error");
        } finally {
            setLoading(false);
        }
    }, [addToast]);

    useEffect(() => {
        void loadAlbums();
    }, [loadAlbums]);

    // Focus & highlight input text when modal opens
    useEffect(() => {
        if (isCreateModalOpen) {
            const timer = setTimeout(() => {
                if (inputRef.current) {
                    inputRef.current.focus();
                    inputRef.current.select();
                }
            }, 50);
            return () => clearTimeout(timer);
        }
    }, [isCreateModalOpen]);

    const openCreateModal = useCallback(() => {
        const nextName = getNextUntitledName(albums);
        setCreateAlbumName(nextName);
        setIsCreateModalOpen(true);
    }, [albums]);

    const handleConfirmCreate = useCallback(async () => {
        const name = createAlbumName.trim();
        if (!name) return;

        try {
            if (await albumRepository.get(name)) {
                addToast(`A folder named "${name}" already exists`, "warning");
                return;
            }

            const now = Date.now();
            await albumRepository.save({
                name,
                created: now,
                updated: now,
                settings: DEFAULT_SETTINGS,
                fileCount: 0,
                completedCount: 0,
            });

            setIsCreateModalOpen(false);
            setCreateAlbumName("");
            addToast(`Folder "${name}" created`, "success");
            await loadAlbums();
        } catch (error) {
            console.error("Failed to create album:", error);
            addToast("Failed to create folder", "error");
        }
    }, [addToast, createAlbumName, loadAlbums]);

    const handleDeleteAlbum = useCallback(
        async (name: string) => {
            if (!window.confirm(`Delete folder "${name}" and all of its files? This cannot be undone.`)) return;

            setBusyAlbum(name);
            try {
                await albumRepository.delete(name);
                await opfs.clearAlbum(name).catch(() => {});
                addToast(`Folder "${name}" deleted`, "info");
                await loadAlbums();
            } catch (error) {
                console.error(`Failed to delete album "${name}":`, error);
                addToast("Failed to delete folder", "error");
            } finally {
                setBusyAlbum(null);
            }
        },
        [addToast, loadAlbums]
    );

    const handleOpenAlbum = useCallback(
        (name: string) => {
            navigate(`/generator?album=${encodeURIComponent(name)}`);
        },
        [navigate]
    );

    return (
        <div className="min-h-0 flex-1 p-4 md:p-6 overflow-y-auto">
            <ToastContainer toasts={toasts} onRemove={removeToast} />

            <div className="mb-6 max-w-7xl mx-auto">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
                            <Folder className="h-6 w-6 text-emerald-400" />
                            Folders
                        </h1>
                        <p className="mt-1 text-sm text-slate-400">
                            Manage and organize your local media folders stored safely in browser storage.
                        </p>
                    </div>

                    <div>
                        <button
                            type="button"
                            onClick={openCreateModal}
                            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-400 hover:from-emerald-300 hover:to-teal-300 px-4 py-2.5 text-xs font-extrabold text-slate-950 shadow-md shadow-emerald-500/20 border border-emerald-300/40 transition-all hover:scale-[1.01] active:scale-[0.99]"
                        >
                            <Plus size={16} className="stroke-[2.5]" />
                            Create Folder
                        </button>
                    </div>
                </div>
            </div>

            <div className="max-w-7xl mx-auto">
                {loading ? (
                    <div className="mt-8 flex items-center justify-center p-12 text-sm text-slate-400">
                        <div className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-400 border-t-transparent mr-2" />
                        Loading folders from browser storage…
                    </div>
                ) : (
                    <>
                        {albums.length === 0 && (
                            <div className="mt-8 rounded-2xl border border-dashed border-white/[0.1] bg-[#13171e]/60 p-12 text-center">
                                <Images className="mx-auto h-12 w-12 text-slate-500" />
                                <h3 className="mt-3 text-base font-semibold text-white">
                                    No folders yet
                                </h3>
                                <p className="mt-1 text-sm text-slate-400">
                                    Create your first folder to get started organizing your media files.
                                </p>
                                <button
                                    type="button"
                                    onClick={openCreateModal}
                                    className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-400 hover:from-emerald-300 hover:to-teal-300 px-4 py-2 text-xs font-extrabold text-slate-950 shadow-md shadow-emerald-500/20 border border-emerald-300/40 transition-all hover:scale-[1.01] active:scale-[0.99]"
                                >
                                    <Plus size={15} className="stroke-[2.5]" />
                                    Create Folder
                                </button>
                            </div>
                        )}

                        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                            {albums.map((album) => (
                                <div
                                    key={album.name}
                                    className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-white/[0.08] bg-[#13171e] shadow-xs transition-all hover:shadow-lg hover:shadow-black/40 hover:border-emerald-500/30"
                                >
                                    {/* Preview header */}
                                    <div
                                        onClick={() => handleOpenAlbum(album.name)}
                                        className="h-32 bg-[#0c0c0e] cursor-pointer overflow-hidden relative flex items-center justify-center border-b border-white/[0.06]"
                                    >
                                        {album.previews && album.previews.length > 0 ? (
                                            <div className="grid grid-cols-2 w-full h-full gap-0.5">
                                                {album.previews.slice(0, 4).map((preview, i) => (
                                                    <img
                                                        key={i}
                                                        src={preview}
                                                        alt=""
                                                        className="w-full h-full object-cover"
                                                    />
                                                ))}
                                            </div>
                                        ) : (
                                            <div className="flex flex-col items-center gap-1 text-slate-500">
                                                <Images size={28} />
                                                <span className="text-xs">Empty folder</span>
                                            </div>
                                        )}
                                    </div>

                                    {/* Card details */}
                                    <div className="p-4 flex-1">
                                        <div className="flex items-start justify-between gap-2">
                                            <h3
                                                onClick={() => handleOpenAlbum(album.name)}
                                                className="line-clamp-1 font-semibold text-white hover:text-emerald-400 cursor-pointer transition-colors"
                                                title={album.name}
                                            >
                                                {album.name}
                                            </h3>
                                        </div>

                                        <p className="mt-1 text-xs text-slate-400">
                                            {album.fileCount} {album.fileCount === 1 ? "file" : "files"}
                                            {album.completedCount !== undefined && album.completedCount > 0 && (
                                                <span className="text-emerald-400 ml-1.5 font-medium">
                                                    ({album.completedCount} complete)
                                                </span>
                                            )}
                                        </p>

                                        <p className="mt-2 text-[11px] text-slate-500">
                                            Updated {new Date(album.updated).toLocaleDateString()}
                                        </p>
                                    </div>

                                    {/* Actions */}
                                    <div className="flex border-t border-white/[0.06] px-3 py-2 gap-2">
                                        <button
                                            type="button"
                                            onClick={() => handleOpenAlbum(album.name)}
                                            className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-emerald-400 hover:bg-emerald-500/10 hover:text-emerald-300 transition-colors"
                                        >
                                            Open <ArrowUpRight size={13} />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => void handleDeleteAlbum(album.name)}
                                            disabled={busyAlbum === album.name}
                                            className="inline-flex items-center justify-center rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-400 hover:bg-rose-500/10 hover:text-rose-300 disabled:opacity-50 transition-colors"
                                            title="Delete Folder"
                                        >
                                            <Trash2 size={13} />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </>
                )}
            </div>

            {/* Create Folder Modal */}
            {isCreateModalOpen && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
                    onClick={(e) => {
                        if (e.target === e.currentTarget) setIsCreateModalOpen(false);
                    }}
                >
                    <div className="relative w-full max-w-md rounded-2xl border border-white/[0.1] bg-[#13171e] p-6 shadow-2xl shadow-black/80">
                        {/* Header */}
                        <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3">
                                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
                                    <FolderPlus size={20} />
                                </div>
                                <div>
                                    <h2 className="text-base font-bold text-white">Create Folder</h2>
                                    <p className="text-xs text-slate-400">Enter a name for your new folder</p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setIsCreateModalOpen(false)}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/[0.06] hover:text-white transition-colors"
                                title="Close"
                            >
                                <X size={16} />
                            </button>
                        </div>

                        {/* Input */}
                        <div className="mt-5 space-y-2">
                            <label htmlFor="album-name-input" className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                                Folder Name
                            </label>
                            <input
                                id="album-name-input"
                                ref={inputRef}
                                type="text"
                                value={createAlbumName}
                                onChange={(e) => setCreateAlbumName(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === "Enter") void handleConfirmCreate();
                                    else if (e.key === "Escape") setIsCreateModalOpen(false);
                                }}
                                placeholder="Untitled"
                                className="w-full rounded-xl border border-white/[0.12] bg-[#0c0c0e] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none focus:ring-1 focus:ring-emerald-400 transition-colors"
                            />
                        </div>

                        {/* Actions */}
                        <div className="mt-6 flex items-center justify-end gap-2.5">
                            <button
                                type="button"
                                onClick={() => setIsCreateModalOpen(false)}
                                className="rounded-xl border border-white/[0.1] px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-white/[0.05] hover:text-white transition-colors"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={() => void handleConfirmCreate()}
                                disabled={!createAlbumName.trim()}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-400 hover:from-emerald-300 hover:to-teal-300 px-4 py-2 text-xs font-extrabold text-slate-950 shadow-md shadow-emerald-500/25 border border-emerald-300/40 disabled:cursor-not-allowed disabled:opacity-50 transition-all hover:scale-[1.01] active:scale-[0.99]"
                            >
                                <Plus size={14} className="stroke-[2.5]" />
                                Create Folder
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
