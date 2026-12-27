/**
 * Strict upload format validation (extension + MIME type + magic bytes).
 * Blocks unsupported formats, disguised double extensions, renamed files,
 * and active/scripted SVG payloads before anything enters OPFS or IndexedDB.
 */

export const ALLOWED_UPLOAD_EXTENSIONS = [
    ".jpg",
    ".jpeg",
    ".png",
    ".webp",
    ".eps",
    ".ai",
    ".svg",
    ".mp4",
    ".mov",
    ".webm",
] as const;

export type AllowedUploadExtension = (typeof ALLOWED_UPLOAD_EXTENSIONS)[number];

/** Strict `<input type="file" accept="...">` value matching our exact allowlist. */
export const UPLOAD_ACCEPT_ATTRIBUTE = [
    ...ALLOWED_UPLOAD_EXTENSIONS,
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/svg+xml",
    "application/postscript",
    "application/illustrator",
    "application/eps",
    "image/eps",
    "image/x-eps",
    "video/mp4",
    "video/quicktime",
    "video/webm",
].join(",");

const ALLOWED_MIMES_BY_EXT: Record<AllowedUploadExtension, ReadonlySet<string>> = {
    ".jpg": new Set(["image/jpeg", "image/jpg", "image/pjpeg"]),
    ".jpeg": new Set(["image/jpeg", "image/jpg", "image/pjpeg"]),
    ".png": new Set(["image/png", "image/x-png"]),
    ".webp": new Set(["image/webp"]),
    ".eps": new Set([
        "application/postscript",
        "application/eps",
        "application/x-eps",
        "image/eps",
        "image/x-eps",
        "application/octet-stream",
    ]),
    ".ai": new Set([
        "application/illustrator",
        "application/postscript",
        "application/pdf",
        "application/octet-stream",
    ]),
    ".svg": new Set(["image/svg+xml"]),
    ".mp4": new Set(["video/mp4", "video/x-m4v"]),
    ".mov": new Set(["video/quicktime", "video/mp4"]),
    ".webm": new Set(["video/webm"]),
};

const DANGEROUS_EXT_SEGMENTS = new Set([
    "exe",
    "dll",
    "bat",
    "cmd",
    "ps1",
    "sh",
    "js",
    "mjs",
    "cjs",
    "ts",
    "php",
    "phtml",
    "py",
    "rb",
    "pl",
    "jsp",
    "asp",
    "aspx",
    "html",
    "htm",
    "xhtml",
    "shtml",
    "swf",
    "jar",
    "vbs",
    "scr",
    "msi",
    "com",
    "pif",
    "hta",
    "cpl",
    "reg",
]);

const QUICKTIME_ATOM_TYPES = new Set(["ftyp", "moov", "mdat", "free", "wide", "skip"]);

const DANGEROUS_SVG_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
    { pattern: /<script\b/i, reason: "SVG contains executable <script> content" },
    { pattern: /<foreignObject\b/i, reason: "SVG contains unsafe <foreignObject> content" },
    { pattern: /<iframe\b|<object\b|<embed\b/i, reason: "SVG contains embedded active content" },
    { pattern: /<[^>]*\s+on[a-z]+\s*=/i, reason: "SVG contains inline event handlers" },
    { pattern: /\b(?:javascript|vbscript)\s*:/i, reason: "SVG contains executable URI scheme" },
    { pattern: /\bdata\s*:\s*text\/html/i, reason: "SVG contains embedded HTML data URI" },
];

export type UploadValidationResult =
    | { ok: true; ext: AllowedUploadExtension }
    | { ok: false; reason: string };

function getExtension(fileName: string): string {
    const dot = fileName.lastIndexOf(".");
    if (dot <= 0 || dot === fileName.length - 1) return "";
    return fileName.slice(dot).toLowerCase();
}

function hasDangerousDoubleExtension(fileName: string): string | null {
    const parts = fileName.toLowerCase().split(".");
    if (parts.length < 3) return null;
    // Check intermediate segments (exclude base name at 0 and final extension at length-1)
    for (let i = 1; i < parts.length - 1; i++) {
        if (DANGEROUS_EXT_SEGMENTS.has(parts[i])) {
            return parts[i];
        }
    }
    return null;
}

function readAscii(bytes: Uint8Array, start: number, length: number): string {
    let out = "";
    const end = Math.min(bytes.length, start + length);
    for (let i = start; i < end; i++) {
        out += String.fromCharCode(bytes[i]);
    }
    return out;
}

function matchesMagicSignature(ext: AllowedUploadExtension, header: Uint8Array): boolean {
    switch (ext) {
        case ".jpg":
        case ".jpeg":
            return (
                header.length >= 3 &&
                header[0] === 0xff &&
                header[1] === 0xd8 &&
                header[2] === 0xff
            );

        case ".png":
            return (
                header.length >= 8 &&
                header[0] === 0x89 &&
                header[1] === 0x50 &&
                header[2] === 0x4e &&
                header[3] === 0x47 &&
                header[4] === 0x0d &&
                header[5] === 0x0a &&
                header[6] === 0x1a &&
                header[7] === 0x0a
            );

        case ".webp":
            return (
                header.length >= 12 &&
                readAscii(header, 0, 4) === "RIFF" &&
                readAscii(header, 8, 4) === "WEBP"
            );

        case ".eps": {
            // DOS EPS binary header
            if (
                header.length >= 4 &&
                header[0] === 0xc5 &&
                header[1] === 0xd0 &&
                header[2] === 0xd3 &&
                header[3] === 0xc6
            ) {
                return true;
            }
            // PostScript EPS header (%!PS or %!)
            const text = readAscii(header, 0, 64).replace(/^\s+/, "");
            return text.startsWith("%!PS") || text.startsWith("%!");
        }

        case ".ai": {
            // Modern PDF-based AI or legacy PostScript-based AI
            const text = readAscii(header, 0, 1024);
            if (text.includes("%PDF-")) return true;
            const trimmed = text.replace(/^\s+/, "");
            return trimmed.startsWith("%!PS") || trimmed.startsWith("%!");
        }

        case ".mp4":
            return header.length >= 8 && readAscii(header, 4, 4) === "ftyp";

        case ".mov":
            return header.length >= 8 && QUICKTIME_ATOM_TYPES.has(readAscii(header, 4, 4));

        case ".webm":
            return (
                header.length >= 4 &&
                header[0] === 0x1a &&
                header[1] === 0x45 &&
                header[2] === 0xdf &&
                header[3] === 0xa3
            );

        case ".svg":
            // Validated separately via full text inspection.
            return true;
    }
}

/**
 * Validates that an uploaded file strictly matches our supported formats by:
 * 1. Non-empty file size
 * 2. Allowed final extension (and no disguised executable/script double extension)
 * 3. Allowed MIME type for that extension (when provided by the browser)
 * 4. Binary magic-byte signature (or safe `<svg>` XML check for SVGs)
 */
export async function validateUploadFile(file: File): Promise<UploadValidationResult> {
    if (!file || !file.name) {
        return { ok: false, reason: "Invalid file" };
    }

    if (file.size <= 0) {
        return { ok: false, reason: "Empty file is not allowed" };
    }

    const dangerous = hasDangerousDoubleExtension(file.name);
    if (dangerous) {
        return {
            ok: false,
            reason: `Blocked suspicious double extension (.${dangerous})`,
        };
    }

    const ext = getExtension(file.name) as AllowedUploadExtension;
    if (!ALLOWED_UPLOAD_EXTENSIONS.includes(ext)) {
        return {
            ok: false,
            reason: ext
                ? `Unsupported format (${ext})`
                : "File has no supported extension",
        };
    }

    const mime = (file.type || "").trim().toLowerCase();
    if (mime && !ALLOWED_MIMES_BY_EXT[ext].has(mime)) {
        return {
            ok: false,
            reason: `File MIME type (${mime}) does not match ${ext}`,
        };
    }

    try {
        if (ext === ".svg") {
            const text = await file.text();
            if (!/<svg\b/i.test(text)) {
                return { ok: false, reason: "File content is not a valid SVG" };
            }
            for (const rule of DANGEROUS_SVG_PATTERNS) {
                if (rule.pattern.test(text)) {
                    return { ok: false, reason: rule.reason };
                }
            }
            return { ok: true, ext };
        }

        const header = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
        if (!matchesMagicSignature(ext, header)) {
            return {
                ok: false,
                reason: `File content does not match ${ext}`,
            };
        }
    } catch {
        return { ok: false, reason: "Could not inspect file content" };
    }

    return { ok: true, ext };
}
