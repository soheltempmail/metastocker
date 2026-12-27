import { embedMetadataInFileBytes } from "@/lib/metadata/embed";
import type { FileWithMetadata } from "@/lib/types";
import { applyLimit, formatKeywords } from "./csvExport";
import type { ExportSettings } from "./types";

interface FsWritableStream {
    write: (data: Blob | BufferSource | string) => Promise<void>;
    close: () => Promise<void>;
}

interface FsFileHandle {
    kind: "file";
    name: string;
    getFile: () => Promise<File>;
    createWritable: () => Promise<FsWritableStream>;
}

interface FsDirectoryHandle {
    kind: "directory";
    name: string;
    entries: () => AsyncIterable<[string, FsFileHandle | FsDirectoryHandle]>;
    queryPermission?: (descriptor: { mode: "read" | "readwrite" }) => Promise<PermissionState>;
    requestPermission?: (descriptor: { mode: "read" | "readwrite" }) => Promise<PermissionState>;
}

type WindowWithDirectoryPicker = Window & {
    showDirectoryPicker?: (options?: {
        id?: string;
        mode?: "read" | "readwrite";
    }) => Promise<FsDirectoryHandle>;
};

export type DirectImportDirectoryHandle = FsDirectoryHandle;

export type DirectImportItemStatus = "imported" | "skipped" | "not-found" | "failed";

export interface DirectImportItemResult {
    fileName: string;
    relativePath?: string;
    status: DirectImportItemStatus;
    reason?: string;
}

export interface DirectImportCounts {
    imported: number;
    skipped: number;
    notFound: number;
    failed: number;
}

export interface DirectImportProgress {
    stage: "scanning" | "importing" | "done";
    folderName: string;
    current: number;
    total: number;
    scannedCount: number;
    currentFileName?: string;
    counts: DirectImportCounts;
    results: DirectImportItemResult[];
}

export interface DirectImportSummary {
    folderName: string;
    scannedCount: number;
    counts: DirectImportCounts;
    results: DirectImportItemResult[];
}

export interface DirectImportOptions {
    settings?: ExportSettings;
    onProgress?: (progress: DirectImportProgress) => void;
    /** Maximum subfolder nesting depth while scanning. Defaults to 10. */
    maxDepth?: number;
}

interface ScannedFile {
    name: string;
    relativePath: string;
    handle: FsFileHandle;
}

const SKIP_DIRS = new Set([".git", "node_modules", "__macosx"]);

/** Returns true when the browser supports the File System Access API folder picker. */
export function isDirectImportSupported(): boolean {
    if (typeof window === "undefined") return false;
    return typeof (window as WindowWithDirectoryPicker).showDirectoryPicker === "function";
}

/**
 * Open the native file manager folder picker and ensure read/write permission.
 * Throws a DOMException named `"AbortError"` when the user cancels.
 */
export async function pickDirectoryForDirectImport(): Promise<DirectImportDirectoryHandle> {
    const picker = (window as WindowWithDirectoryPicker).showDirectoryPicker;
    if (typeof picker !== "function") {
        throw new Error("Direct Import requires a Chromium browser (Chrome, Edge, Brave, or Opera) over HTTPS or localhost.");
    }

    const handle = await picker({
        id: "metastocker-direct-import",
        mode: "readwrite",
    });

    if (typeof handle.queryPermission === "function") {
        const current = await handle.queryPermission({ mode: "readwrite" });
        if (current !== "granted" && typeof handle.requestPermission === "function") {
            const requested = await handle.requestPermission({ mode: "readwrite" });
            if (requested !== "granted") {
                throw new Error("Write permission was denied for the selected folder.");
            }
        }
    }

    return handle;
}

async function scanDirectory(
    dirHandle: FsDirectoryHandle,
    prefix: string,
    depth: number,
    maxDepth: number,
    out: Map<string, ScannedFile[]>,
    onFileFound?: (count: number) => void,
    counter = { count: 0 }
): Promise<void> {
    if (depth > maxDepth) return;

    for await (const [entryName, entryHandle] of dirHandle.entries()) {
        if (entryHandle.kind === "directory") {
            if (SKIP_DIRS.has(entryName.toLowerCase())) continue;
            const nextPrefix = prefix ? `${prefix}/${entryName}` : entryName;
            await scanDirectory(entryHandle, nextPrefix, depth + 1, maxDepth, out, onFileFound, counter);
            continue;
        }

        const key = entryName.trim().toLowerCase();
        const relativePath = prefix ? `${prefix}/${entryName}` : entryName;
        const list = out.get(key) ?? [];
        list.push({ name: entryName, relativePath, handle: entryHandle });
        out.set(key, list);
        counter.count += 1;
        onFileFound?.(counter.count);
    }
}

function getCandidateNames(file: FileWithMetadata): string[] {
    const candidates: string[] = [];
    const seen = new Set<string>();

    for (const raw of [file.originalName, file.fileName]) {
        const trimmed = raw?.trim();
        if (!trimmed) continue;
        const key = trimmed.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        candidates.push(trimmed);
    }

    return candidates;
}

function addCount(counts: DirectImportCounts, status: DirectImportItemStatus): void {
    if (status === "imported") counts.imported += 1;
    else if (status === "skipped") counts.skipped += 1;
    else if (status === "not-found") counts.notFound += 1;
    else counts.failed += 1;
}

/**
 * Scan the selected folder, match album files by filename, and write metadata
 * directly into each matching file's contents using the File System Access API.
 */
export async function directImportMetadataToFolder(
    dirHandle: DirectImportDirectoryHandle,
    files: FileWithMetadata[],
    options: DirectImportOptions = {}
): Promise<DirectImportSummary> {
    const { settings = {}, onProgress, maxDepth = 10 } = options;
    const folderName = dirHandle.name || "Selected folder";
    const total = files.length;
    const counts: DirectImportCounts = { imported: 0, skipped: 0, notFound: 0, failed: 0 };
    const results: DirectImportItemResult[] = [];
    const index = new Map<string, ScannedFile[]>();
    let scannedCount = 0;

    onProgress?.({
        stage: "scanning",
        folderName,
        current: 0,
        total,
        scannedCount: 0,
        counts: { ...counts },
        results: [],
    });

    await scanDirectory(dirHandle, "", 0, maxDepth, index, (count) => {
        scannedCount = count;
        if (count === 1 || count % 25 === 0) {
            onProgress?.({
                stage: "scanning",
                folderName,
                current: 0,
                total,
                scannedCount: count,
                counts: { ...counts },
                results: [],
            });
        }
    });

    for (let i = 0; i < files.length; i++) {
        const item = files[i];
        const candidates = getCandidateNames(item);
        const displayName = candidates[0] || item.fileName || item.id;

        onProgress?.({
            stage: "importing",
            folderName,
            current: i,
            total,
            scannedCount,
            currentFileName: displayName,
            counts: { ...counts },
            results: [...results],
        });

        let matches: ScannedFile[] | undefined;
        for (const candidate of candidates) {
            const found = index.get(candidate.toLowerCase());
            if (found && found.length > 0) {
                matches = found;
                break;
            }
        }

        if (!matches || matches.length === 0) {
            const result: DirectImportItemResult = {
                fileName: displayName,
                status: "not-found",
                reason: "No matching filename in selected folder",
            };
            results.push(result);
            addCount(counts, result.status);
            continue;
        }

        const title = applyLimit(item.title, settings.titleLimit);
        const description = applyLimit(item.description, settings.descriptionLimit);
        const keywords = formatKeywords(item.keywords, settings, ", ");

        if (!title && !description && !keywords) {
            const result: DirectImportItemResult = {
                fileName: matches[0].name,
                relativePath: matches[0].relativePath,
                status: "skipped",
                reason: "No metadata to import",
            };
            results.push(result);
            addCount(counts, result.status);
            continue;
        }

        for (const match of matches) {
            try {
                const diskFile = await match.handle.getFile();
                const buffer = await diskFile.arrayBuffer();
                const embedded = embedMetadataInFileBytes(match.name, buffer, {
                    title,
                    description,
                    keywords,
                });

                if (embedded.status === "unsupported") {
                    const result: DirectImportItemResult = {
                        fileName: match.name,
                        relativePath: match.relativePath,
                        status: "skipped",
                        reason: embedded.reason,
                    };
                    results.push(result);
                    addCount(counts, result.status);
                    continue;
                }

                const writable = await match.handle.createWritable();
                await writable.write(new Uint8Array(embedded.bytes));
                await writable.close();

                const result: DirectImportItemResult = {
                    fileName: match.name,
                    relativePath: match.relativePath,
                    status: "imported",
                };
                results.push(result);
                addCount(counts, result.status);
            } catch (error) {
                const result: DirectImportItemResult = {
                    fileName: match.name,
                    relativePath: match.relativePath,
                    status: "failed",
                    reason: error instanceof Error ? error.message : "Could not write metadata to file",
                };
                results.push(result);
                addCount(counts, result.status);
            }
        }
    }

    onProgress?.({
        stage: "done",
        folderName,
        current: total,
        total,
        scannedCount,
        counts: { ...counts },
        results: [...results],
    });

    return {
        folderName,
        scannedCount,
        counts,
        results,
    };
}
