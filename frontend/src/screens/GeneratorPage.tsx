
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Input } from "@/components/ui/Input";
import { ToastContainer } from "@/components/Toast";
import { ColorFilterDropdown } from "@/components/generator/ColorFilterDropdown";
import { EmptyState } from "@/components/generator/EmptyState";
import { FileGrid, type ColorFilter, type GridSize, getMetadataStatus } from "@/components/generator/FileGrid";
import { GridSizeDropdown } from "@/components/generator/GridSizeDropdown";
import { MetadataPanel } from "@/components/generator/MetadataPanel";
import { ControlPanel } from "@/components/generator/ControlPanel";
import CSVExportMenu from "@/components/generator/CSVExportMenu";
import ProcessingConfirmModal, { getProviderStats } from "@/components/generator/ProcessingConfirmModal";
import ProcessingStatus from "@/components/generator/ProcessingStatus";
import { useToast } from "@/lib/hooks/useToast";
import {
    createThumbnail,
    createThumbnailDataUrl,
    createPngThumbnailDataUrl,
    createVectorThumbnail,
    convertVectorToJpeg,
    rasterizeSvgToJpeg,
    extractVideoFrame,
    isVectorFile,
    isGhostscriptLoaded,
    loadGhostscript,
} from "@/lib/media";
import { buildExifCacheKey, readExif } from "@/lib/metadata/exif";
import { albumRepository, exifCacheRepository, fileRepository, opfs, settingsRepository } from "@/lib/storage";
import UploadProgressModal, {
    type UploadProgressState,
    type UploadResult,
    type UploadStage,
} from "@/components/generator/UploadProgressModal";
import type {
    FileWithMetadata,
    GenerationProgress,
    GenerationState,
    GeneratorSettings,
    ProcessingResult,
    ProviderSettings,
} from "@/lib/types";
import {
    Copy,
    Plus,
    RotateCw,
    Sparkles,
    UploadCloud,
    X,
} from "lucide-react";

import { buildKeyQueue } from "@/lib/generator/keyRotation";
import { generateMetadataForFile } from "@/lib/generator/providerClient";
import { getSession, useSession } from "@/lib/auth/session";
import { ENFORCE_CREDITS, REQUIRE_LOGIN } from "@/lib/config/features";
import WorkspaceLoadingModal, {
    type WorkspaceCheckStep,
} from "@/components/generator/WorkspaceLoadingModal";
import {
    consumeJwtToken,
    getLocalTokenQuota,
    syncTokenQuotaJwt,
    type TokenQuotaState,
} from "@/lib/generator/tokenQuota";

const DEFAULT_SETTINGS: GeneratorSettings = {
    useMetadataContext: false,
    useMultiFrames: true,
    use4FrameGrid: false,
    singleWordKeywords: true,
    titleMin: 80,
    titleLimit: 120,
    descriptionMin: 80,
    descriptionLimit: 120,
    keywordsMin: 40,
    keywordsLimit: 50,
};



function sleepUnthrottled(ms: number, signal?: AbortSignal): Promise<void> {
    if (ms <= 0 || signal?.aborted) return Promise.resolve();
    const deadline = Date.now() + ms;
    return new Promise<void>((resolve) => {
        let settled = false;
        const finish = () => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            signal?.removeEventListener("abort", finish);
            if (typeof document !== "undefined") {
                document.removeEventListener("visibilitychange", onVisible);
            }
            resolve();
        };
        const onVisible = () => {
            if (Date.now() >= deadline) finish();
        };
        const timer = setTimeout(finish, ms);
        signal?.addEventListener("abort", finish, { once: true });
        if (typeof document !== "undefined") {
            document.addEventListener("visibilitychange", onVisible);
        }
    });
}

interface GeneratorPageProps {
    isActive?: boolean;
}

export default function GeneratorPage({ isActive = true }: GeneratorPageProps) {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const urlAlbumName = isActive ? searchParams.get("album") : null;
    const promptContext = isActive ? searchParams.get("prompt") : null;
    const promptTitle = (isActive ? searchParams.get("promptTitle") : null) || "Prompt from library";
    const { toasts, addToast, removeToast } = useToast();
    const [showPromptContext, setShowPromptContext] = useState(true);

    const [albumName, setAlbumName] = useState("");
    const [settings, setSettings] = useState<GeneratorSettings>(DEFAULT_SETTINGS);
    const [files, setFiles] = useState<FileWithMetadata[]>([]);
    const [selectedFileId, setSelectedFileId] = useState<string | null>(null);
    const [gridSize, setGridSize] = useState<GridSize>("medium");
    const [colorFilter, setColorFilter] = useState<ColorFilter>("all");
    const [isDragging, setIsDragging] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [uploadProgress, setUploadProgress] = useState<UploadProgressState | null>(null);

    const [isConfirmOpen, setIsConfirmOpen] = useState(false);
    const [isCheckingWorkspace, setIsCheckingWorkspace] = useState(true);
    const [workspaceCheckStep, setWorkspaceCheckStep] = useState<WorkspaceCheckStep>("session");
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [generationState, setGenerationState] = useState<GenerationState>("idle");
    const isGenerating = generationState === "running" || generationState === "paused";
    const [generationProgress, setGenerationProgress] = useState<GenerationProgress>({
        state: "idle",
        current: 0,
        total: 0,
        canResume: false,
    });
    const [statusMessage, setStatusMessage] = useState<string>();
    const [currentFileName, setCurrentFileName] = useState<string>();
    const [activeProvider, setActiveProvider] = useState<string>();
    const [etaSeconds, setEtaSeconds] = useState<number>();
    const [succeededCount, setSucceededCount] = useState(0);
    const [failedCount, setFailedCount] = useState(0);
    const [providers, setProviders] = useState<ProviderSettings[]>([]);
    const [singleGeneratingId, setSingleGeneratingId] = useState<string | null>(null);
    const keyQueueIndexRef = useRef(0);
    const session = useSession();
    const tokenUserId = session?.user?.id || "guest";
    const tokenTier = session?.user?.tier || "free";

    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const objectUrlsRef = useRef<Set<string>>(new Set());
    const loadedAlbumRef = useRef<string | null>(null);
    const hasInitializedRef = useRef(false);
    const wasActiveRef = useRef(isActive);
    const loadRequestRef = useRef(0);
    const filesRef = useRef<FileWithMetadata[]>([]);
    const dragCounterRef = useRef(0);
    const generationStateRef = useRef<GenerationState>("idle");
    const stoppedRef = useRef(false);
    const pauseResolverRef = useRef<(() => void) | null>(null);
    const runAbortControllerRef = useRef<AbortController | null>(null);

    useEffect(() => {
        filesRef.current = files;
    }, [files]);

    useEffect(() => {
        setShowPromptContext(Boolean(promptContext));
    }, [promptContext]);

    useEffect(() => {
        generationStateRef.current = generationState;
    }, [generationState]);

    const consumeOneToken = useCallback(async (): Promise<TokenQuotaState> => {
        return consumeJwtToken(tokenUserId, tokenTier, session?.token, 1);
    }, [session?.token, tokenTier, tokenUserId]);

    const providerStats = useMemo(() => getProviderStats(providers), [providers]);

    const trackObjectUrl = useCallback((url: string) => {
        objectUrlsRef.current.add(url);
        return url;
    }, []);

    const revokeObjectUrl = useCallback((url?: string) => {
        if (!url?.startsWith("blob:")) return;
        URL.revokeObjectURL(url);
        objectUrlsRef.current.delete(url);
    }, []);

    // Revoke any object URLs when the page unmounts
    useEffect(() => {
        const urls = objectUrlsRef.current;
        return () => {
            urls.forEach((url) => URL.revokeObjectURL(url));
            urls.clear();
        };
    }, []);

    const loadAlbumData = useCallback(
        async (name: string) => {
            const albumNameToLoad = name.trim();
            if (!albumNameToLoad) return;

            const requestId = ++loadRequestRef.current;
            const urlsToRelease = new Set(objectUrlsRef.current);

            try {
                const storedFiles = await fileRepository.getByAlbum(albumNameToLoad);
                const loadedFiles: FileWithMetadata[] = await Promise.all(
                    storedFiles.map(async (stored) => {
                        const base: FileWithMetadata = {
                            id: stored.id,
                            file: stored.file,
                            thumbnail: stored.thumbnail,
                            fileName: stored.fileName,
                            originalName: stored.originalName,
                            preview: stored.preview?.startsWith("blob:") ? undefined : stored.preview,
                            type: stored.type,
                            title: stored.metadata?.title ?? "",
                            description: stored.metadata?.description ?? "",
                            keywords: stored.metadata?.keywords ?? "",
                        };

                        try {
                            if (!base.preview) {
                                let original = base.file;
                                if (!original) {
                                    const fromOpfs = await opfs.getOriginalByFileId(albumNameToLoad, stored.id);
                                    original = fromOpfs?.blob;
                                }

                                if (base.thumbnail) {
                                    base.preview = trackObjectUrl(URL.createObjectURL(base.thumbnail));
                                } else if (original) {
                                    if (base.type === "video") {
                                        base.preview = trackObjectUrl(URL.createObjectURL(original));
                                    } else if (base.fileName.toLowerCase().endsWith(".svg")) {
                                        const rasterized = await rasterizeSvgToJpeg(original, 1024, 0.85);
                                        if (rasterized) {
                                            base.thumbnail = rasterized;
                                            base.preview = trackObjectUrl(URL.createObjectURL(rasterized));
                                        } else {
                                            base.preview = createVectorThumbnail(base.fileName);
                                        }
                                    } else if (isVectorFile(base.fileName)) {
                                        base.preview = createVectorThumbnail(base.fileName);
                                    } else {
                                        try {
                                            const thumbnail = await createThumbnail(original);
                                            base.thumbnail = thumbnail;
                                            base.preview = trackObjectUrl(URL.createObjectURL(thumbnail));
                                        } catch {
                                            base.preview = trackObjectUrl(URL.createObjectURL(original));
                                        }
                                    }
                                }
                            }
                        } catch (error) {
                            console.error(`Could not render "${stored.fileName}":`, error);
                        }

                        return base;
                    })
                );

                if (requestId !== loadRequestRef.current) {
                    loadedFiles.forEach((file) => revokeObjectUrl(file.preview));
                    return;
                }

                const album = await albumRepository.get(albumNameToLoad);
                if (album?.settings) {
                    setSettings({ ...DEFAULT_SETTINGS, ...album.settings });
                }

                urlsToRelease.forEach((url) => {
                    URL.revokeObjectURL(url);
                    objectUrlsRef.current.delete(url);
                });

                setFiles(loadedFiles);
                setSelectedFileId(loadedFiles[0]?.id ?? null);
            } catch (error) {
                console.error(`Failed to load album "${albumNameToLoad}":`, error);
                addToast("Failed to load folder files", "error");
            }
        },
        [addToast, revokeObjectUrl, trackObjectUrl]
    );

    // Run startup checks once on mount (session -> providers/quota -> workspace folder)
    useEffect(() => {
        if (hasInitializedRef.current) return;
        let cancelled = false;

        const initialize = async () => {
            setIsCheckingWorkspace(true);
            setWorkspaceCheckStep("session");

            try {
                const resolvedSession = REQUIRE_LOGIN ? await getSession().catch(() => null) : null;
                if (cancelled) return;

                setWorkspaceCheckStep("providers");
                const resolvedUserId = resolvedSession?.user?.id || "guest";
                const resolvedTier = resolvedSession?.user?.tier || "free";

                const [loadedProviders] = await Promise.all([
                    settingsRepository.getAllProviders().catch(() => [] as ProviderSettings[]),
                    ENFORCE_CREDITS
                        ? syncTokenQuotaJwt(resolvedUserId, resolvedTier, resolvedSession?.token).catch(() => null)
                        : Promise.resolve(null),
                ]);
                if (cancelled) return;
                setProviders(loadedProviders);

                setWorkspaceCheckStep("workspace");
                if (urlAlbumName) {
                    loadedAlbumRef.current = urlAlbumName;
                    hasInitializedRef.current = true;
                    setAlbumName(urlAlbumName);
                    await loadAlbumData(urlAlbumName);
                    return;
                }

                try {
                    const defaults = await settingsRepository.getGeneratorDefaults();
                    if (!cancelled && defaults) {
                        setSettings({ ...DEFAULT_SETTINGS, ...defaults, useMultiFrames: true });
                    }
                } catch {
                    // Local defaults are fine
                }

                const albums = await albumRepository.getAll().catch(() => []);
                const existingNames = new Set(albums.map((album) => album.name));
                let counter = 1;
                let newName = `Untitled ${String(counter).padStart(2, "0")}`;
                while (existingNames.has(newName)) {
                    counter += 1;
                    newName = `Untitled ${String(counter).padStart(2, "0")}`;
                }

                if (!cancelled) {
                    loadedAlbumRef.current = newName;
                    hasInitializedRef.current = true;
                    setAlbumName(newName);
                    await loadAlbumData(newName);
                }
            } finally {
                if (!cancelled) {
                    setIsCheckingWorkspace(false);
                }
            }
        };

        void initialize();
        return () => {
            cancelled = true;
        };
    }, [loadAlbumData, urlAlbumName]);

    // When returning to the generator tab (while kept mounted), refresh providers and handle ?album= switches
    useEffect(() => {
        const becameActive = isActive && !wasActiveRef.current;
        wasActiveRef.current = isActive;
        if (!isActive || !hasInitializedRef.current) return;

        if (becameActive) {
            void settingsRepository
                .getAllProviders()
                .then((loaded) => setProviders(loaded))
                .catch(() => {});
        }
        if (urlAlbumName && urlAlbumName !== loadedAlbumRef.current) {
            loadedAlbumRef.current = urlAlbumName;
            setAlbumName(urlAlbumName);
            void loadAlbumData(urlAlbumName);
        }
    }, [isActive, urlAlbumName, loadAlbumData]);

    // Switching album name in the control panel
    useEffect(() => {
        const nextName = albumName.trim();
        if (!nextName || loadedAlbumRef.current === nextName) return;
        loadedAlbumRef.current = nextName;
        void loadAlbumData(nextName);
    }, [albumName, loadAlbumData]);

    useEffect(() => {
        const timer = setTimeout(() => {
            void settingsRepository.saveGeneratorDefaults(settings).catch(() => {});
        }, 500);
        return () => clearTimeout(timer);
    }, [settings]);

    const syncAlbumCounts = useCallback(async (name: string) => {
        const trimmed = name.trim();
        if (!trimmed) return;
        try {
            const rows = await fileRepository.getByAlbum(trimmed);
            const album = await albumRepository.get(trimmed);
            if (!album) return;
            const completedCount = Math.min(album.completedCount ?? 0, rows.length);
            if (rows.length !== album.fileCount || completedCount !== album.completedCount) {
                await albumRepository.update(trimmed, { fileCount: rows.length, completedCount });
            }
        } catch (error) {
            console.error(`Could not sync counts for album "${trimmed}":`, error);
        }
    }, []);

    /** Store originals in OPFS and metadata/thumbnails in IndexedDB. */
    const processFiles = useCallback(
        async (incoming: File[]) => {
            if (REQUIRE_LOGIN && !session) {
                addToast("Please log in before uploading files", "warning");
                navigate("/login");
                return;
            }

            const targetAlbum = albumName.trim();
            if (!targetAlbum) {
                addToast("Enter a folder name first", "warning");
                return;
            }
            if (incoming.length === 0) return;

            setIsSaving(true);
            const added: FileWithMetadata[] = [];
            const results: UploadResult[] = [];
            let completedCount = 0;

            const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
            // Hold each stage on screen long enough to read. Only the first file of a
            // batch is paced, so uploading hundreds of files stays fast.
            const STAGE_DWELL_MS = 350;
            let stageShownAt = 0;
            let dwellStages = true;
            const updateStage = async (stage: UploadStage, currentFileName?: string) => {
                if (dwellStages && stageShownAt > 0) {
                    const remaining = STAGE_DWELL_MS - (Date.now() - stageShownAt);
                    if (remaining > 0) await new Promise<void>((resolve) => setTimeout(resolve, remaining));
                }
                stageShownAt = Date.now();
                setUploadProgress((prev) => (prev ? { ...prev, stage, currentFileName } : prev));
                await tick();
            };

            setUploadProgress({
                stage: "uploading",
                total: incoming.length,
                completed: 0,
                currentFileName: incoming[0]?.name,
                results: [],
            });
            await tick();
            stageShownAt = Date.now();

            for (const file of incoming) {
                dwellStages = completedCount === 0;
                const id = crypto.randomUUID();
                const isVideo = file.type.startsWith("video/");
                const isSvg = file.type === "image/svg+xml" || file.name.toLowerCase().endsWith(".svg");
                const isVector = isVectorFile(file.name) && !isSvg;
                const isPng = file.type === "image/png" || file.name.toLowerCase().endsWith(".png");

                let thumbnail: Blob | undefined;
                let preview: string | undefined;
                let title = "";
                let description = "";
                let keywords = "";

                const result: UploadResult = { name: file.name, hasMetadata: false };

                await updateStage("uploading", file.name);

                // Ghostscript and the vector converter only start up here, once a file
                // that needs them has actually been uploaded.
                let convertedVector: Blob | null = null;
                await updateStage("converting", file.name);
                if (isVector) {
                    try {
                        if (!isGhostscriptLoaded()) {
                            await loadGhostscript();
                        }
                        convertedVector = await convertVectorToJpeg(file);
                    } catch {
                        convertedVector = null;
                    }
                }

                await updateStage("compressing", file.name);

                try {
                    if (isVideo) {
                        thumbnail = await extractVideoFrame(file, 300);
                        preview = trackObjectUrl(URL.createObjectURL(thumbnail));
                    } else if (isVector) {
                        if (convertedVector) {
                            thumbnail = convertedVector;
                            preview = await createThumbnailDataUrl(convertedVector, 300);
                        } else {
                            preview = createVectorThumbnail(file.name);
                        }
                    } else if (isSvg) {
                        // SVG cannot be sent to vision providers as-is: rasterize it to a
                        // JPEG thumbnail (flattened onto white). The grid keeps showing the
                        // SVG badge from the file name, and the original file is what gets
                        // stored, downloaded and exported.
                        thumbnail = (await rasterizeSvgToJpeg(file, 1024, 0.85)) ?? undefined;
                        if (thumbnail) {
                            preview = await createThumbnailDataUrl(thumbnail, 300);
                        } else {
                            preview = trackObjectUrl(URL.createObjectURL(file));
                        }
                    } else if (isPng) {
                        thumbnail = await createThumbnail(file, 300);
                        preview = await createPngThumbnailDataUrl(file);
                    } else {
                        thumbnail = await createThumbnail(file, 300);
                        preview = await createThumbnailDataUrl(thumbnail, 300);
                    }
                } catch (error) {
                    console.error(`Could not create thumbnail for "${file.name}":`, error);
                    preview = isSvg || isVideo ? trackObjectUrl(URL.createObjectURL(file)) : undefined;
                }

                // EXIF is only checked now, as part of the upload. A hit in the browser
                // cache avoids re-reading (and re-parsing) the file entirely.
                await updateStage("checking-exif", file.name);
                const isJpeg =
                    !isVideo &&
                    !isVector &&
                    !isSvg &&
                    (file.type.includes("jpeg") ||
                        file.name.toLowerCase().endsWith(".jpg") ||
                        file.name.toLowerCase().endsWith(".jpeg"));
                if (isJpeg) {
                    const cacheKey = buildExifCacheKey(file);
                    try {
                        const cached = await exifCacheRepository.get(cacheKey);
                        if (cached) {
                            title = cached.title;
                            description = cached.description;
                            keywords = cached.keywords;
                            result.fromCache = true;
                        } else {
                            // Reads the EXIF block locally with piexifjs.
                            const exif = await readExif(file);
                            title = exif.title;
                            description = exif.description;
                            keywords = exif.keywords;
                            if (exif.title || exif.description || exif.keywords) {
                                await exifCacheRepository.save({ key: cacheKey, ...exif, updated: Date.now() });
                            }
                        }
                    } catch {
                        // Unreadable EXIF is fine; the file is still added.
                    }
                }

                result.hasMetadata = Boolean(title || description || keywords);
                results.push(result);
                completedCount += 1;
                setUploadProgress((prev) =>
                    prev ? { ...prev, completed: completedCount, results: [...results] } : prev
                );

                const item: FileWithMetadata = {
                    id,
                    file,
                    thumbnail,
                    fileName: file.name,
                    preview,
                    type: isVideo ? "video" : "image",
                    title,
                    description,
                    keywords,
                };
                added.push(item);

                // Save to OPFS
                try {
                    await opfs.saveOriginal(targetAlbum, id, file.name, file);
                } catch (error) {
                    console.error(`Could not store original for "${file.name}" in OPFS:`, error);
                }

                // Save record to IndexedDB
                try {
                    await fileRepository.save({
                        id,
                        albumName: targetAlbum,
                        fileName: file.name,
                        file,
                        thumbnail,
                        preview: preview?.startsWith("blob:") ? undefined : preview,
                        metadata: { id, title, description, keywords },
                        type: item.type,
                    });
                } catch (error) {
                    console.error(`Could not save metadata for "${file.name}":`, error);
                    addToast(`Failed to save ${file.name}`, "error");
                }
            }

            // Upload finished: load the new files into the grid and show the check summary.
            setUploadProgress((prev) =>
                prev
                    ? {
                          ...prev,
                          stage: "done",
                          completed: completedCount,
                          currentFileName: undefined,
                          results: [...results],
                      }
                    : prev
            );

            if (added.length > 0) {
                setFiles((prev) => [...prev, ...added]);
                setSelectedFileId((prev) => prev ?? added[0].id);

                try {
                    const existing = await albumRepository.get(targetAlbum);
                    const now = Date.now();
                    await albumRepository.save({
                        name: targetAlbum,
                        created: existing?.created ?? now,
                        updated: now,
                        settings,
                        fileCount: (existing?.fileCount ?? 0) + added.length,
                        completedCount: existing?.completedCount ?? 0,
                        sourceFolder: existing?.sourceFolder,
                        csvData: existing?.csvData,
                    });
                } catch (error) {
                    console.error(`Could not update album "${targetAlbum}":`, error);
                }

                addToast(`Added ${added.length} ${added.length === 1 ? "file" : "files"}`, "success");

                // Let the navbar know content now exists in this browser.
                try {
                    window.dispatchEvent(new Event("taggen-upload-change"));
                } catch {
                    // Ignore environments without window events.
                }
            }

            setIsSaving(false);
        },
        [addToast, albumName, navigate, session, settings, trackObjectUrl]
    );

    const handleFileUpload = useCallback(
        (event: React.ChangeEvent<HTMLInputElement>) => {
            const uploaded = Array.from(event.target.files ?? []);
            event.target.value = "";
            void processFiles(uploaded);
        },
        [processFiles]
    );

    const handleDragOver = useCallback((event: React.DragEvent) => {
        event.preventDefault();
        event.stopPropagation();
        event.dataTransfer.dropEffect = "copy";
    }, []);

    const handleDragEnter = useCallback((event: React.DragEvent) => {
        event.preventDefault();
        event.stopPropagation();
        dragCounterRef.current += 1;
        setIsDragging(true);
    }, []);

    const handleDragLeave = useCallback((event: React.DragEvent) => {
        event.preventDefault();
        event.stopPropagation();
        dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
        if (dragCounterRef.current === 0) {
            setIsDragging(false);
        }
    }, []);

    const handleDrop = useCallback(
        (event: React.DragEvent) => {
            event.preventDefault();
            event.stopPropagation();
            dragCounterRef.current = 0;
            setIsDragging(false);
            const droppedFiles = Array.from(event.dataTransfer.files);
            if (droppedFiles.length > 0) {
                void processFiles(droppedFiles);
            }
        },
        [processFiles]
    );

    const handleDeleteFile = useCallback(
        async (id: string) => {
            const removed = filesRef.current.find((file) => file.id === id);
            revokeObjectUrl(removed?.preview);

            try {
                await fileRepository.delete(id);
                await opfs.deleteOriginal(albumName, id).catch(() => {});
                setFiles((prev) => {
                    const updated = prev.filter((file) => file.id !== id);
                    setSelectedFileId((current) => (current === id ? (updated[0]?.id ?? null) : current));
                    return updated;
                });
                await syncAlbumCounts(albumName);
                addToast("File removed", "info");
            } catch (error) {
                console.error(`Could not delete file "${id}":`, error);
                addToast("Failed to remove file", "error");
            }
        },
        [addToast, albumName, revokeObjectUrl, syncAlbumCounts]
    );

    const handleMetadataChange = useCallback(
        (id: string, field: "title" | "description" | "keywords", value: string) => {
            setFiles((prev) =>
                prev.map((file) => {
                    if (file.id !== id) return file;
                    const updated = { ...file, [field]: value };
                    void fileRepository
                        .update(id, {
                            metadata: {
                                id,
                                title: updated.title,
                                description: updated.description,
                                keywords: updated.keywords,
                            },
                        })
                        .catch(() => addToast("Failed to save metadata", "error"));
                    return updated;
                })
            );
        },
        [addToast]
    );

    const handleMetadataReplace = useCallback(
        (id: string, metadata: { title: string; description: string; keywords: string }) => {
            const nextMetadata = {
                id,
                title: metadata.title,
                description: metadata.description,
                keywords: metadata.keywords,
            };
            setFiles((prev) =>
                prev.map((file) => (file.id === id ? { ...file, ...metadata } : file))
            );
            void fileRepository
                .update(id, { metadata: nextMetadata })
                .catch(() => addToast("Failed to save metadata", "error"));
        },
        [addToast]
    );

    const waitWhilePaused = useCallback(() => {
        if (generationStateRef.current !== "paused") return Promise.resolve();
        return new Promise<void>((resolve) => {
            pauseResolverRef.current = resolve;
        });
    }, []);

    const handlePauseGeneration = useCallback(() => {
        if (generationStateRef.current !== "running") return;
        generationStateRef.current = "paused";
        setGenerationState("paused");
        setGenerationProgress((prev) => ({ ...prev, state: "paused" }));
        setStatusMessage("Generation paused");
    }, []);

    const handleResumeGeneration = useCallback(() => {
        if (generationStateRef.current !== "paused") return;
        generationStateRef.current = "running";
        setGenerationState("running");
        setGenerationProgress((prev) => ({ ...prev, state: "running" }));
        setStatusMessage("Generating metadata…");
        pauseResolverRef.current?.();
        pauseResolverRef.current = null;
    }, []);

    const handleStopGeneration = useCallback(() => {
        stoppedRef.current = true;
        runAbortControllerRef.current?.abort();
        runAbortControllerRef.current = null;
        pauseResolverRef.current?.();
        pauseResolverRef.current = null;
        generationStateRef.current = "stopped";
        setGenerationState("stopped");
        setGenerationProgress((prev) => ({ ...prev, state: "stopped", canResume: false }));
        setStatusMessage("Generation stopped");
        setCurrentFileName(undefined);
        setActiveProvider(undefined);
        setEtaSeconds(0);
    }, []);

    const handleDismissStatus = useCallback(() => {
        generationStateRef.current = "idle";
        setGenerationState("idle");
        setGenerationProgress({ state: "idle", current: 0, total: 0, canResume: false });
        setStatusMessage(undefined);
        setCurrentFileName(undefined);
        setActiveProvider(undefined);
        setEtaSeconds(undefined);
        setSucceededCount(0);
        setFailedCount(0);
    }, []);

    const handleGenerateSingleFile = useCallback(
        async (fileId: string) => {
            const target = files.find((f) => f.id === fileId);
            if (!target || isGenerating || singleGeneratingId) return;

            const keyQueue = buildKeyQueue(providers);
            if (ENFORCE_CREDITS && keyQueue.length > 0) {
                const latestQuota = getLocalTokenQuota(tokenUserId, tokenTier);
                if (!latestQuota.is_unlimited && latestQuota.remaining <= 0) {
                    addToast(
                        `Daily token limit reached (${latestQuota.used}/${latestQuota.daily_limit}). Upgrade to Pro for unlimited generation.`,
                        "error"
                    );
                    return;
                }
            }

            setSingleGeneratingId(fileId);

            try {
                const { result, providerUsed, nextIndex, fallbackError } = await generateMetadataForFile({
                    file: target,
                    albumName,
                    providers,
                    settings,
                    promptContext,
                    keyQueue,
                    startIndex: keyQueueIndexRef.current,
                    onKeyChange: (activeKey) => {
                        const modelLabel =
                            activeKey.model && activeKey.model !== "auto"
                                ? `${activeKey.provider} • ${activeKey.model} (Key #${activeKey.keyIndex})`
                                : `${activeKey.provider} (Key #${activeKey.keyIndex})`;
                        setActiveProvider(modelLabel);
                    },
                    onModelSwitch: ({ failedModel, nextModel, reason }) => {
                        addToast(
                            nextModel
                                ? `${failedModel} not working (${reason}) — switching to ${nextModel}`
                                : `${failedModel} not working (${reason})`,
                            "warning"
                        );
                    },
                });
                keyQueueIndexRef.current = nextIndex;
                setActiveProvider(providerUsed);
                handleMetadataReplace(target.id, {
                    title: result.title,
                    description: result.description,
                    keywords: result.keywords,
                });

                if (ENFORCE_CREDITS && providerUsed !== "Local Stock Engine") {
                    await consumeOneToken();
                }

                if (fallbackError) {
                    addToast(`Used local fallback (${fallbackError})`, "warning");
                } else {
                    addToast(`Generated metadata using ${providerUsed}`, "success");
                }
            } catch (err: any) {
                addToast(err?.message || "Failed to generate metadata", "error");
            } finally {
                setSingleGeneratingId(null);
                setActiveProvider(undefined);
            }
        },
        [
            albumName,
            consumeOneToken,
            files,
            handleMetadataReplace,
            isGenerating,
            promptContext,
            providers,
            settings,
            singleGeneratingId,
            tokenTier,
            tokenUserId,
            addToast,
        ]
    );

    const runGeneration = useCallback(
        async (targets: FileWithMetadata[]) => {
            if (targets.length === 0) return;

            const keyQueue = buildKeyQueue(providers);
            if (ENFORCE_CREDITS && keyQueue.length > 0) {
                const latestQuota = getLocalTokenQuota(tokenUserId, tokenTier);
                if (!latestQuota.is_unlimited && latestQuota.remaining <= 0) {
                    addToast(
                        `Daily token limit reached (${latestQuota.used}/${latestQuota.daily_limit}). Upgrade to Pro for unlimited generation.`,
                        "error"
                    );
                    return;
                }
            }

            stoppedRef.current = false;
            runAbortControllerRef.current?.abort();
            const runController = new AbortController();
            runAbortControllerRef.current = runController;
            generationStateRef.current = "running";
            const totalKeys = keyQueue.length;
            const delayMs =
                totalKeys === 0 ? 250 : totalKeys <= 2 ? 6_000 : totalKeys <= 4 ? 3_000 : 1_500;

            setGenerationState("running");
            setGenerationProgress({
                state: "running",
                current: 0,
                total: targets.length,
                canResume: true,
            });
            setStatusMessage("Generating metadata…");
            setSucceededCount(0);
            setFailedCount(0);
            setCurrentFileName(undefined);
            setActiveProvider(undefined);

            let completed = 0;
            let successes = 0;
            let failures = 0;
            let fallbackCount = 0;
            let lastFallbackError = "";

            for (const file of targets) {
                if (stoppedRef.current) break;
                await waitWhilePaused();
                if (stoppedRef.current) break;

                setCurrentFileName(file.originalName || file.fileName);
                setEtaSeconds(Math.ceil(((targets.length - completed) * delayMs) / 1000));

                try {
                    const { result: metadata, providerUsed, nextIndex, fallbackError } = await generateMetadataForFile({
                        file,
                        albumName,
                        providers,
                        settings,
                        promptContext,
                        keyQueue,
                        startIndex: keyQueueIndexRef.current,
                        onKeyChange: (activeKey) => {
                            const modelLabel =
                                activeKey.model && activeKey.model !== "auto"
                                    ? `${activeKey.provider} • ${activeKey.model} (Key #${activeKey.keyIndex})`
                                    : `${activeKey.provider} (Key #${activeKey.keyIndex})`;
                            setActiveProvider(modelLabel);
                        },
                        onModelSwitch: ({ failedModel, nextModel, reason }) => {
                            addToast(
                                nextModel
                                    ? `${failedModel} not working (${reason}) — switching to ${nextModel}`
                                    : `${failedModel} not working (${reason})`,
                                "warning"
                            );
                        },
                        signal: runController.signal,
                    });
                    if (stoppedRef.current || runController.signal.aborted) break;
                    keyQueueIndexRef.current = nextIndex;
                    setActiveProvider(providerUsed);

                    handleMetadataReplace(file.id, {
                        title: metadata.title,
                        description: metadata.description,
                        keywords: metadata.keywords,
                    });
                    if (fallbackError) {
                        fallbackCount += 1;
                        lastFallbackError = fallbackError;
                    }
                    successes += 1;

                    if (ENFORCE_CREDITS && providerUsed !== "Local Stock Engine") {
                        const tokenResult = await consumeOneToken();
                        if (!tokenResult.is_unlimited && tokenResult.remaining <= 0) {
                            addToast("Daily token limit reached. Remaining files paused.", "warning");
                            stoppedRef.current = true;
                        }
                    }
                } catch {
                    if (stoppedRef.current || runController.signal.aborted) break;
                    failures += 1;
                }

                completed += 1;
                setSucceededCount(successes);
                setFailedCount(failures);
                setGenerationProgress({
                    state: generationStateRef.current,
                    current: completed,
                    total: targets.length,
                    canResume: true,
                });

                if (completed < targets.length && delayMs > 0 && !stoppedRef.current) {
                    await sleepUnthrottled(delayMs, runController.signal);
                }
            }

            if (runAbortControllerRef.current === runController) {
                runAbortControllerRef.current = null;
            }
            const wasStopped = stoppedRef.current;
            const finalState: GenerationState = wasStopped ? "stopped" : "completed";
            generationStateRef.current = finalState;
            setGenerationState(finalState);
            setGenerationProgress({
                state: finalState,
                current: completed,
                total: targets.length,
                canResume: false,
            });
            setStatusMessage(wasStopped ? "Generation stopped" : "Generation complete");
            setCurrentFileName(undefined);
            setActiveProvider(undefined);
            setEtaSeconds(0);
            addToast(
                wasStopped
                    ? `Generation stopped after ${completed} files`
                    : fallbackCount > 0
                      ? `Generated ${completed} files (${fallbackCount} used local fallback: ${lastFallbackError})`
                      : `Generated metadata for ${completed} files`,
                wasStopped || fallbackCount > 0 ? "warning" : "success"
            );
        },
        [
            addToast,
            albumName,
            consumeOneToken,
            handleMetadataReplace,
            promptContext,
            providerStats,
            providers,
            settings,
            tokenTier,
            tokenUserId,
            waitWhilePaused,
        ]
    );

    const selectedFile = useMemo(
        () => files.find((file) => file.id === selectedFileId) ?? null,
        [files, selectedFileId]
    );

    const filterCounts = useMemo(
        () => ({
            all: files.length,
            complete: files.filter((file) => getMetadataStatus(file.title, file.description, file.keywords, settings) === "complete").length,
            partial: files.filter((file) => getMetadataStatus(file.title, file.description, file.keywords, settings) === "partial").length,
            empty: files.filter((file) => getMetadataStatus(file.title, file.description, file.keywords, settings) === "empty").length,
        }),
        [files, settings]
    );

    const visibleFiles = useMemo(() => {
        return files.filter((file) => {
            if (colorFilter === "all") return true;
            return getMetadataStatus(file.title, file.description, file.keywords, settings) === colorFilter;
        });
    }, [colorFilter, files, settings]);

    const generateButtonLabel =
        colorFilter === "partial"
            ? "Generate Red"
            : colorFilter === "empty"
                ? "Generate Empty"
                : colorFilter === "complete"
                    ? "Regenerate Green All"
                    : "Generate All";

    const gridSizeControl = (
        <GridSizeDropdown value={gridSize} onChange={setGridSize} dropdownPosition="bottom" />
    );

    const gridFilterControls = (
        <ColorFilterDropdown
            value={colorFilter}
            onChange={setColorFilter}
            counts={filterCounts}
            dropdownPosition="bottom"
        />
    );

    return (
        <div
            className="flex min-h-0 flex-1 flex-col relative h-full"
            onDragOver={handleDragOver}
            onDragEnter={handleDragEnter}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
        >
            <ToastContainer toasts={toasts} onRemove={removeToast} />

            {/* Global Drag Overlay */}
            {isDragging && (
                <div className="absolute inset-0 z-50 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-emerald-500 bg-emerald-500/10 backdrop-blur-sm pointer-events-none transition-all">
                    <div className="rounded-2xl bg-gray-900 p-6 shadow-2xl text-center border border-emerald-500/20">
                        <UploadCloud className="mx-auto h-12 w-12 text-emerald-400 animate-bounce" />
                        <h3 className="mt-2 text-base font-bold text-white">Drop images or videos here</h3>
                        <p className="mt-1 text-xs text-gray-400">
                            Files will be added directly to <span className="font-semibold text-emerald-400">{albumName || "current folder"}</span>
                        </p>
                    </div>
                </div>
            )}

            <div className="flex min-h-0 flex-1 gap-2 h-full">
                <ControlPanel
                    albumName={albumName}
                    settings={settings}
                    onAlbumNameChange={setAlbumName}
                    onSettingsChange={(partial) => setSettings((prev) => ({ ...prev, ...partial }))}
                    onOpenApiKeys={() => {
                        const returnTo = albumName.trim()
                            ? `/metadata?album=${encodeURIComponent(albumName.trim())}`
                            : "/metadata";
                        navigate("/metadata/api", { state: { returnTo } });
                    }}
                    apiKeyCount={providerStats.totalKeys}
                    providerCount={providerStats.totalProviders}
                    className="hidden md:block"
                    style={{ width: 216 }}
                />

                <div className="flex min-w-0 flex-1 flex-col gap-3">
                    {promptContext && showPromptContext && (
                        <div className="flex items-start gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3">
                            <Sparkles size={16} className="mt-0.5 shrink-0 text-emerald-400" />
                            <div className="min-w-0 flex-1">
                                <p className="text-xs font-semibold text-emerald-300">{promptTitle}</p>
                                <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-slate-300">
                                    {promptContext}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => {
                                    void navigator.clipboard
                                        .writeText(promptContext)
                                        .then(() => addToast("Prompt copied", "success"))
                                        .catch(() => addToast("Could not copy prompt", "error"));
                                }}
                                className="rounded-lg border border-white/10 p-1.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                                title="Copy prompt"
                            >
                                <Copy size={14} />
                            </button>
                            <button
                                type="button"
                                onClick={() => setShowPromptContext(false)}
                                className="rounded-lg border border-white/10 p-1.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                                title="Dismiss prompt context"
                            >
                                <X size={14} />
                            </button>
                        </div>
                    )}

                    <div className="flex min-h-0 flex-1 gap-2">
                        <div className="relative flex min-w-0 flex-[4] flex-col gap-2">
                            <ProcessingStatus
                                progress={generationProgress}
                                statusMessage={statusMessage}
                                currentFileName={currentFileName}
                                provider={activeProvider}
                                etaSeconds={etaSeconds}
                                succeeded={succeededCount}
                                failed={failedCount}
                                onPause={handlePauseGeneration}
                                onResume={handleResumeGeneration}
                                onStop={handleStopGeneration}
                                onDismiss={handleDismissStatus}
                            />
                            {files.length === 0 ? (
                                <div className="relative flex min-h-0 flex-1 flex-col">
                                    {/* Floating toolbar so the controls stay reachable with no files */}
                                    <div className="pointer-events-none absolute inset-x-3 top-3 z-30 flex items-start justify-between gap-2">
                                        <div className="pointer-events-auto">{gridSizeControl}</div>
                                        <div className="pointer-events-auto">{gridFilterControls}</div>
                                    </div>
                                    <EmptyState
                                        albumName={albumName}
                                        isDragging={isDragging}
                                        isUnauthenticated={REQUIRE_LOGIN && !session}
                                        onDragOver={handleDragOver}
                                        onDragEnter={handleDragEnter}
                                        onDragLeave={handleDragLeave}
                                        onDrop={handleDrop}
                                        onFileUpload={handleFileUpload}
                                        onLoginRequired={() => navigate("/login")}
                                    />
                                </div>
                            ) : (
                                <FileGrid
                                    files={visibleFiles}
                                    selectedFileId={selectedFileId}
                                    onSelectFile={setSelectedFileId}
                                    onDeleteFile={(id) => void handleDeleteFile(id)}
                                    onGenerateFile={handleGenerateSingleFile}
                                    generatingFileId={singleGeneratingId}
                                    processingFileId={generationState === "running" ? (files.find((f) => f.fileName === currentFileName || f.originalName === currentFileName)?.id ?? null) : null}
                                    showGenerateButton={!isGenerating}
                                    apiKeyCount={providerStats.totalKeys}
                                    gridSize={gridSize}
                                    settings={settings}
                                    activeModelName={activeProvider}
                                    topLeftControls={gridSizeControl}
                                    topRightControls={gridFilterControls}
                                />
                            )}
                            {/* Floating Bottom Action Bar: Generate All & Export */}
                            <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 z-40">
                                <div className="pointer-events-auto flex items-center gap-2 rounded-2xl border border-white/15 bg-slate-950/75 p-1.5 backdrop-blur-xl shadow-2xl shadow-black/50">
                                    <button
                                        type="button"
                                        onClick={() => setIsConfirmOpen(true)}
                                        disabled={visibleFiles.length === 0 || providerStats.totalKeys === 0}
                                        className="h-10 rounded-xl bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-400 hover:from-emerald-300 hover:to-teal-300 px-5 text-xs sm:text-sm font-extrabold text-slate-950 shadow-md shadow-emerald-500/25 border border-emerald-300/40 disabled:cursor-not-allowed disabled:opacity-60 transition-all hover:scale-[1.01] active:scale-[0.99] flex items-center justify-center gap-1.5 whitespace-nowrap"
                                        title={
                                            visibleFiles.length === 0
                                                ? colorFilter === "all"
                                                    ? "Upload files before generating"
                                                    : "No files match the active filter"
                                                : providerStats.totalKeys === 0
                                                    ? "Add at least one API key to generate"
                                                    : `Generate metadata for ${visibleFiles.length} ${visibleFiles.length === 1 ? "file" : "files"}`
                                        }
                                    >
                                        {colorFilter === "complete" ? (
                                            <RotateCw className="w-4 h-4" />
                                        ) : (
                                            <Sparkles className="w-4 h-4" />
                                        )}
                                        <span>{generateButtonLabel}</span>
                                    </button>
                                    <CSVExportMenu
                                        albumName={albumName}
                                        files={files}
                                        settings={settings}
                                        onToast={addToast}
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Right Panel: Metadata Inspector (Always visible on desktop, responsive on smaller screens) */}
                        <div className={`${files.length > 0 ? "w-full lg:w-[340px] xl:w-[360px]" : "hidden lg:block w-[320px] xl:w-[350px]"} shrink-0 flex flex-col h-full`}>
                            <MetadataPanel
                                selectedFile={selectedFile}
                                fileCount={files.length}
                                onMetadataChange={handleMetadataChange}
                                settings={settings}
                                className="w-full h-full"
                            />
                        </div>
                    </div>
                </div>

                <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    hidden
                    accept="image/*,video/*,.eps,.ai,.svg,application/postscript,application/illustrator"
                    onChange={handleFileUpload}
                />
            </div>

            <WorkspaceLoadingModal
                isOpen={isCheckingWorkspace}
                currentStep={workspaceCheckStep}
                albumName={urlAlbumName || albumName || undefined}
            />

            <UploadProgressModal
                progress={uploadProgress}
                onClose={() => setUploadProgress(null)}
            />

            <ProcessingConfirmModal
                isOpen={isConfirmOpen}
                fileCount={visibleFiles.length}
                files={visibleFiles}
                providerStats={providerStats}
                onClose={() => setIsConfirmOpen(false)}
                onConfirm={() => void runGeneration([...visibleFiles])}
            />

        </div>
    );
}
