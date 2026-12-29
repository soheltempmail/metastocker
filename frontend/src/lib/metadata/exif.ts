import piexif from "piexifjs";

export interface JpegEmbedMetadata {
    title: string;
    description: string;
    keywords: string;
}

/**
 * Stable key for caching a file's EXIF result in browser storage.
 * Built only from file metadata so a cache hit avoids reading the file at all.
 */
export function buildExifCacheKey(file: File): string {
    return `${file.name.toLowerCase()}|${file.size}|${file.lastModified}`;
}

/** Read EXIF from a file with the browser parser (piexifjs). */
export async function readExif(file: Blob): Promise<JpegEmbedMetadata> {
    return readExifFromJpeg(await file.arrayBuffer());
}

/** Read EXIF data from a JPEG/EXIF-enabled file/buffer.
 * Returns title, description, and keywords if present, otherwise defaults. */
export function readExifFromJpeg(buffer: ArrayBuffer): JpegEmbedMetadata {
    try {
        const jpeg = arrayBufferToBinaryString(buffer);
        const exifObj = piexif.load(jpeg);

        const title = (exifObj["0th"]?.[piexif.ImageIFD.Artist] ?? "").toString();
        const description = (exifObj["0th"]?.[piexif.ImageIFD.ImageDescription] ?? "").toString();
        const keywords = (exifObj["0th"]?.[piexif.ImageIFD.Software] ?? "").toString();

        return {
            title: title.trim() || "",
            description: description.trim() || "",
            keywords: keywords.trim() || "",
        };
    } catch {
        return { title: "", description: "", keywords: "" };
    }
}

function arrayBufferToBinaryString(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer);
    let binary = "";
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunkSize)));
    }
    return binary;
}

function binaryStringToArrayBuffer(binary: string): ArrayBuffer {
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
}

/**
 * Lightweight, fully local self-test: write metadata into a tiny JPEG and
 * confirm the EXIF APP1 segment is present. Used by the control panel to show a
 * green/red EXIF indicator with no network access.
 */
export function isExifEngineReady(): boolean {
    if (typeof document === "undefined") return false;
    try {
        const canvas = document.createElement("canvas");
        canvas.width = 8;
        canvas.height = 8;
        const ctx = canvas.getContext("2d");
        if (!ctx) return false;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, 8, 8);

        const dataUrl = canvas.toDataURL("image/jpeg");
        const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
        const binary = atob(base64);
        const buffer = new ArrayBuffer(binary.length);
        const bytes = new Uint8Array(buffer);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);

        const tagged = new Uint8Array(embedMetadataInJpeg(buffer, {
            title: "TagGen",
            description: "self-test",
            keywords: "selftest",
        }));

        for (let i = 0; i < tagged.length - 10; i++) {
            if (tagged[i] !== 0xff || tagged[i + 1] !== 0xe1) continue;
            let marker = "";
            for (let j = 0; j < 4; j++) marker += String.fromCharCode(tagged[i + 4 + j]);
            if (marker === "Exif") return true;
        }
        return false;
    } catch {
        return false;
    }
}

/** Embeds title (Artist), description (ImageDescription) and keywords (Software)
 * into a JPEG file's EXIF data. Returns a new ArrayBuffer with the same image
 * pixels plus the EXIF segment added by piexifjs. */
export function embedMetadataInJpeg(buffer: ArrayBuffer, metadata: JpegEmbedMetadata): ArrayBuffer {
    const jpeg = arrayBufferToBinaryString(buffer);
    const exifObj = piexif.load(jpeg);
    const zero = exifObj["0th"] ?? (exifObj["0th"] = {});

    if (metadata.title) zero[piexif.ImageIFD.Artist] = metadata.title;
    if (metadata.description) zero[piexif.ImageIFD.ImageDescription] = metadata.description;
    if (metadata.keywords) zero[piexif.ImageIFD.Software] = metadata.keywords;

    const exifBytes = piexif.dump(exifObj);
    const updated = piexif.insert(exifBytes, jpeg);
    return binaryStringToArrayBuffer(updated);
}