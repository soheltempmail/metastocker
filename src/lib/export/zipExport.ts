/**
 * ZIP export for a Generator album: full-resolution originals from OPFS plus
 * a marketplace-formatted metadata CSV at the root of the archive.
 */

import JSZip from "jszip";
import { embedMetadataInJpeg } from "@/lib/metadata/exif";
import { opfs } from "@/lib/storage";
import type { FileWithMetadata } from "@/lib/types";
import { generateCSV } from "./csvExport";
import type { ExportFileItem, ExportSettings, StockCsvFormat } from "./types";

export interface ZipExportOptions {
    /** CSV layout used for the metadata file. Defaults to the generic layout. */
    format?: StockCsvFormat;
    settings?: ExportSettings;
    /** Override the metadata CSV file name. */
    csvFileName?: string;
    /** Embed title/description/keywords into JPEG originals. Defaults to true. */
    embedExif?: boolean;
    /** Receives 0-100 while the archive is being compressed. */
    onProgress?: (percent: number) => void;
}

/** Convert generator files into CSV rows. */
export function toExportItems(files: FileWithMetadata[]): ExportFileItem[] {
    return files.map((file) => ({
        fileName: file.fileName,
        originalName: file.originalName,
        title: file.title,
        description: file.description,
        keywords: file.keywords,
    }));
}

function safeName(value: string, fallback: string): string {
    return value.replace(/[\\/:*?"<>|]/g, "_").trim() || fallback;
}

function uniqueName(name: string, used: Set<string>): string {
    if (!used.has(name)) {
        used.add(name);
        return name;
    }

    const dot = name.lastIndexOf(".");
    const base = dot > 0 ? name.slice(0, dot) : name;
    const extension = dot > 0 ? name.slice(dot) : "";
    let counter = 2;
    while (used.has(`${base}_${counter}${extension}`)) counter += 1;
    const result = `${base}_${counter}${extension}`;
    used.add(result);
    return result;
}

/** Download a blob through a temporary anchor element. */
export function downloadBlob(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
}

/** Build the ZIP archive without triggering a download. */
export async function createAlbumZip(
    albumName: string,
    files: FileWithMetadata[],
    options: ZipExportOptions = {}
): Promise<Blob> {
    if (files.length === 0) {
        throw new Error("No files to export");
    }

    const { format = "generic", settings = {}, embedExif = true, onProgress } = options;
    const zip = new JSZip();
    const safeAlbumName = safeName(albumName, "album");
    const csvName = safeName(
        options.csvFileName ?? `${safeAlbumName}_metadata.csv`,
        "metadata.csv"
    );

    zip.file(
        csvName,
        generateCSV(toExportItems(files), { format, settings })
    );
    onProgress?.(0);

    const usedNames = new Set<string>([csvName]);

    for (const file of files) {
        // Prefer the full-resolution original in OPFS; fall back to the
        // in-memory copy when the album was never persisted to disk.
        let blob: Blob | undefined;
        try {
            const original = await opfs.getOriginalByFileId(albumName, file.id);
            blob = original?.blob;
        } catch {
            blob = undefined;
        }
        blob ??= file.file instanceof Blob ? file.file : undefined;
        if (!blob) continue;

        if (
            embedExif &&
            /\.jpe?g$/i.test(file.fileName) &&
            (file.title || file.description || file.keywords)
        ) {
            try {
                const embedded = embedMetadataInJpeg(await blob.arrayBuffer(), {
                    title: file.title,
                    description: file.description,
                    keywords: file.keywords,
                });
                blob = new Blob([embedded], { type: "image/jpeg" });
            } catch {
                // Keep the untouched original if EXIF embedding fails.
            }
        }

        const entryName = uniqueName(
            safeName(file.originalName || file.fileName, file.id),
            usedNames
        );
        zip.file(entryName, blob);
    }

    return zip.generateAsync(
        { type: "blob", compression: "DEFLATE", compressionOptions: { level: 4 } },
        (metadata) => onProgress?.(Math.round(metadata.percent))
    );
}

/** Build the ZIP archive and download it as `<AlbumName>-export.zip`. */
export async function exportAlbumZip(
    albumName: string,
    files: FileWithMetadata[],
    options: ZipExportOptions = {}
): Promise<void> {
    const blob = await createAlbumZip(albumName, files, options);
    const safeAlbumName = safeName(albumName, "album");
    downloadBlob(blob, `${safeAlbumName}-export.zip`);
    options.onProgress?.(100);
}
