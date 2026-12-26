/**
 * Origin Private File System (OPFS) storage for original content files.
 * Layout: /{albumName}/{fileId}/{fileName}
 * Metadata, thumbnails, and previews stay in IndexedDB (lib/storage/index.ts).
 */

const ROOT_DIR_NAME = "taggen";

function isOpfsSupported(): boolean {
    return typeof navigator !== "undefined" && !!navigator.storage?.getDirectory;
}

function sanitizeSegment(value: string): string {
    let out = "";
    for (const ch of value) {
        if (ch === "/" || ch === "\\" || ch === ":" || ch === "*" || ch === "?" || ch === '"' || ch === "<" || ch === ">" || ch === "|" || ch < " ") {
            out += "_";
        } else {
            out += ch;
        }
    }
    out = out.trim();
    return out || "untitled";
}

type OpfsDirHandle = FileSystemDirectoryHandle & {
    values(): AsyncIterableIterator<FileSystemHandle>;
    move?: (name: string, newName: string) => Promise<void>;
};

function asDir(handle: FileSystemDirectoryHandle): OpfsDirHandle {
    return handle as OpfsDirHandle;
}

async function getRootDir(): Promise<FileSystemDirectoryHandle> {
    if (!isOpfsSupported()) {
        throw new Error("OPFS is not supported in this browser.");
    }
    return navigator.storage.getDirectory();
}

async function getAlbumDir(albumName: string, create = true): Promise<FileSystemDirectoryHandle> {
    const root = await getRootDir();
    const top = await root.getDirectoryHandle(sanitizeSegment(ROOT_DIR_NAME), { create });
    return top.getDirectoryHandle(sanitizeSegment(albumName), { create });
}

async function getFileDir(albumName: string, fileId: string, create = true): Promise<FileSystemDirectoryHandle> {
    const albumDir = await getAlbumDir(albumName, create);
    return albumDir.getDirectoryHandle(sanitizeSegment(fileId), { create });
}

export async function saveOriginal(
    albumName: string,
    fileId: string,
    fileName: string,
    blob: Blob
): Promise<void> {
    const fileDir = await getFileDir(albumName, fileId, true);
    const handle = await fileDir.getFileHandle(sanitizeSegment(fileName), { create: true });
    const writable = await handle.createWritable();
    await writable.write(blob);
    await writable.close();
}

export async function getOriginal(
    albumName: string,
    fileId: string,
    fileName: string
): Promise<Blob | null> {
    try {
        const fileDir = await getFileDir(albumName, fileId, false);
        const handle = await fileDir.getFileHandle(sanitizeSegment(fileName));
        return await handle.getFile();
    } catch {
        return null;
    }
}

/** Finds the first file stored under a fileId directory (used when name is unknown). */
export async function getOriginalByFileId(
    albumName: string,
    fileId: string
): Promise<{ blob: Blob; fileName: string } | null> {
    try {
        const fileDir = await getFileDir(albumName, fileId, false);
        for await (const entry of asDir(fileDir).values()) {
            if (entry.kind === "file") {
                const handle = entry as FileSystemFileHandle;
                const file = await handle.getFile();
                return { blob: file, fileName: handle.name };
            }
        }
        return null;
    } catch {
        return null;
    }
}

export async function writeOriginal(
    albumName: string,
    fileId: string,
    fileName: string,
    data: Blob | ArrayBuffer | string
): Promise<void> {
    const blob = data instanceof Blob ? data : new Blob([data]);
    await saveOriginal(albumName, fileId, fileName, blob);
}

export async function deleteOriginal(albumName: string, fileId: string): Promise<void> {
    try {
        const albumDir = await getAlbumDir(albumName, false);
        await albumDir.removeEntry(sanitizeSegment(fileId), { recursive: true });
    } catch {
        // Already gone
    }
}

export async function clearAlbum(albumName: string): Promise<void> {
    try {
        const root = await getRootDir();
        const top = await root.getDirectoryHandle(sanitizeSegment(ROOT_DIR_NAME), { create: false });
        await top.removeEntry(sanitizeSegment(albumName), { recursive: true });
    } catch {
        // Already gone
    }
}

export async function renameAlbum(oldName: string, newName: string): Promise<void> {
    try {
        const root = await getRootDir();
        const top = asDir(await root.getDirectoryHandle(sanitizeSegment(ROOT_DIR_NAME), { create: false }));
        await top.removeEntry(sanitizeSegment(newName), { recursive: true });
        if (typeof top.move === "function") {
            await top.move(sanitizeSegment(oldName), sanitizeSegment(newName));
            return;
        }
    } catch {
        // Fall through to copy fallback
    }
    try {
        const files = await listAlbumFiles(oldName);
        for (const item of files) {
            await saveOriginal(newName, item.fileId, item.fileName, item.blob);
        }
        await clearAlbum(oldName);
    } catch {
        // Give up silently
    }
}

export async function clearAll(): Promise<void> {
    try {
        const root = await getRootDir();
        await root.removeEntry(sanitizeSegment(ROOT_DIR_NAME), { recursive: true });
    } catch {
        // Already gone
    }
}

export async function getAlbumSize(albumName: string): Promise<number> {
    try {
        const albumDir = await getAlbumDir(albumName, false);
        let total = 0;
        for await (const entry of asDir(albumDir).values()) {
            if (entry.kind === "file") {
                const file = await (entry as FileSystemFileHandle).getFile();
                total += file.size;
            } else if (entry.kind === "directory") {
                const sub = entry as FileSystemDirectoryHandle;
                for await (const subEntry of asDir(sub).values()) {
                    if (subEntry.kind === "file") {
                        const file = await (subEntry as FileSystemFileHandle).getFile();
                        total += file.size;
                    }
                }
            }
        }
        return total;
    } catch {
        return 0;
    }
}

export async function listAlbumFiles(albumName: string): Promise<Array<{ fileId: string; fileName: string; blob: Blob }>> {
    const results: Array<{ fileId: string; fileName: string; blob: Blob }> = [];
    try {
        const albumDir = await getAlbumDir(albumName, false);
        for await (const entry of asDir(albumDir).values()) {
            if (entry.kind !== "directory") continue;
            const fileDir = entry as FileSystemDirectoryHandle;
            for await (const fileEntry of asDir(fileDir).values()) {
                if (fileEntry.kind !== "file") continue;
                const handle = fileEntry as FileSystemFileHandle;
                const blob = await handle.getFile();
                results.push({ fileId: fileDir.name, fileName: handle.name, blob });
            }
        }
    } catch {
        // Empty or missing album folder
    }
    return results;
}
