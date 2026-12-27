import { embedMetadataInJpeg, type JpegEmbedMetadata } from "./exif";

export interface EmbedMetadataInput extends JpegEmbedMetadata {
    /** Optional pre-split keywords list. If omitted, `keywords` is split on commas/newlines. */
    keywordList?: string[];
}

export type EmbedFileResult =
    | { status: "embedded"; bytes: Uint8Array; mimeType: string }
    | { status: "unsupported"; reason: string };

const XMP_JPEG_HEADER = "http://ns.adobe.com/xap/1.0/\0";
const XMP_PNG_KEYWORD = "XML:com.adobe.xmp";
const PNG_SIGNATURE = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder("utf-8");

function escapeXml(value: string): string {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
}

function splitKeywords(keywords: string, keywordList?: string[]): string[] {
    const source = keywordList ?? keywords.split(/[,\n;]+/);
    const seen = new Set<string>();
    const out: string[] = [];

    for (const raw of source) {
        const clean = raw.trim();
        if (!clean) continue;
        const key = clean.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(clean);
    }

    return out;
}

/**
 * Build a UTF-8 Adobe XMP packet containing dc:title, dc:description,
 * dc:subject (keywords), and photoshop:Headline.
 */
export function buildXmpPacket(metadata: EmbedMetadataInput): string {
    const title = metadata.title?.trim() ?? "";
    const description = metadata.description?.trim() ?? "";
    const keywords = splitKeywords(metadata.keywords ?? "", metadata.keywordList);

    const fields: string[] = [];

    if (title) {
        const escapedTitle = escapeXml(title);
        fields.push(
            `      <dc:title><rdf:Alt><rdf:li xml:lang="x-default">${escapedTitle}</rdf:li></rdf:Alt></dc:title>`,
            `      <photoshop:Headline>${escapedTitle}</photoshop:Headline>`
        );
    }

    if (description) {
        const escapedDesc = escapeXml(description);
        fields.push(
            `      <dc:description><rdf:Alt><rdf:li xml:lang="x-default">${escapedDesc}</rdf:li></rdf:Alt></dc:description>`
        );
    }

    if (keywords.length > 0) {
        const items = keywords
            .map((keyword) => `          <rdf:li>${escapeXml(keyword)}</rdf:li>`)
            .join("\n");
        fields.push(
            `      <dc:subject>\n        <rdf:Bag>\n${items}\n        </rdf:Bag>\n      </dc:subject>`
        );
    }

    return [
        `<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>`,
        `<x:xmpmeta xmlns:x="adobe:ns:meta/">`,
        `  <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">`,
        `    <rdf:Description rdf:about=""`,
        `      xmlns:dc="http://purl.org/dc/elements/1.1/"`,
        `      xmlns:photoshop="http://ns.adobe.com/photoshop/1.0/">`,
        ...fields,
        `    </rdf:Description>`,
        `  </rdf:RDF>`,
        `</x:xmpmeta>`,
        `<?xpacket end="w"?>`,
    ].join("\n");
}

function concatBytes(chunks: Uint8Array[]): Uint8Array {
    const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
    const result = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
        result.set(chunk, offset);
        offset += chunk.length;
    }
    return result;
}

function startsWithAscii(bytes: Uint8Array, start: number, ascii: string): boolean {
    if (start + ascii.length > bytes.length) return false;
    for (let i = 0; i < ascii.length; i++) {
        if (bytes[start + i] !== ascii.charCodeAt(i)) return false;
    }
    return true;
}

function isStandaloneJpegMarker(marker: number): boolean {
    return marker === 0x01 || marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7);
}

/**
 * Losslessly insert or replace an Adobe XMP APP1 segment inside a JPEG buffer.
 * Preserves all image scan data, EXIF, ICC profiles, and other metadata segments.
 */
export function embedXmpInJpeg(buffer: ArrayBuffer, metadata: EmbedMetadataInput): Uint8Array {
    const src = new Uint8Array(buffer);
    if (src.length < 4 || src[0] !== 0xff || src[1] !== 0xd8) {
        throw new Error("Invalid JPEG file header");
    }

    const headerBytes = textEncoder.encode(XMP_JPEG_HEADER);
    const xmpBytes = textEncoder.encode(buildXmpPacket(metadata));
    const segmentLength = 2 + headerBytes.length + xmpBytes.length;
    if (segmentLength > 0xffff) {
        throw new Error("Metadata XMP packet exceeds JPEG APP1 segment limit");
    }

    const xmpSegment = new Uint8Array(2 + segmentLength);
    xmpSegment[0] = 0xff;
    xmpSegment[1] = 0xe1;
    xmpSegment[2] = (segmentLength >> 8) & 0xff;
    xmpSegment[3] = segmentLength & 0xff;
    xmpSegment.set(headerBytes, 4);
    xmpSegment.set(xmpBytes, 4 + headerBytes.length);

    const beforeInsert: Uint8Array[] = [src.subarray(0, 2)]; // SOI
    const afterInsert: Uint8Array[] = [];
    let inserted = false;
    let offset = 2;

    while (offset + 1 < src.length) {
        // Skip optional 0xFF fill bytes
        while (offset < src.length && src[offset] !== 0xff) offset += 1;
        if (offset >= src.length) break;

        const markerStart = offset;
        while (offset < src.length && src[offset] === 0xff) offset += 1;
        if (offset >= src.length) break;

        const marker = src[offset];
        offset += 1;

        // Start of Scan (0xDA) or End of Image (0xD9): keep remainder verbatim
        if (marker === 0xda || marker === 0xd9) {
            inserted = true;
            afterInsert.push(src.subarray(markerStart));
            offset = src.length;
            break;
        }

        if (isStandaloneJpegMarker(marker)) {
            const target = inserted ? afterInsert : beforeInsert;
            target.push(src.subarray(markerStart, offset));
            continue;
        }

        if (offset + 2 > src.length) {
            afterInsert.push(src.subarray(markerStart));
            offset = src.length;
            break;
        }

        const segLen = (src[offset] << 8) | src[offset + 1];
        const segEnd = offset + segLen;
        if (segLen < 2 || segEnd > src.length) {
            afterInsert.push(src.subarray(markerStart));
            offset = src.length;
            break;
        }

        const payloadStart = offset + 2;
        const isExistingXmp =
            marker === 0xe1 && startsWithAscii(src, payloadStart, XMP_JPEG_HEADER);

        if (!isExistingXmp) {
            const chunk = src.subarray(markerStart, segEnd);
            // Keep APP0 (JFIF) and non-XMP APP1 (EXIF) before the XMP segment
            if (!inserted && (marker === 0xe0 || marker === 0xe1)) {
                beforeInsert.push(chunk);
            } else {
                inserted = true;
                afterInsert.push(chunk);
            }
        }

        offset = segEnd;
    }

    if (offset < src.length) {
        afterInsert.push(src.subarray(offset));
    }

    return concatBytes([...beforeInsert, xmpSegment, ...afterInsert]);
}

// Lazy-initialized CRC32 lookup table for PNG chunks.
let crcTable: Uint32Array | null = null;
function getCrcTable(): Uint32Array {
    if (crcTable) return crcTable;
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) {
            c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        }
        table[n] = c >>> 0;
    }
    crcTable = table;
    return table;
}

function crc32(typeBytes: Uint8Array, dataBytes: Uint8Array): number {
    const table = getCrcTable();
    let crc = 0xffffffff;
    for (let i = 0; i < typeBytes.length; i++) {
        crc = table[(crc ^ typeBytes[i]) & 0xff] ^ (crc >>> 8);
    }
    for (let i = 0; i < dataBytes.length; i++) {
        crc = table[(crc ^ dataBytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
}

function writeUint32BE(target: Uint8Array, offset: number, value: number): void {
    target[offset] = (value >>> 24) & 0xff;
    target[offset + 1] = (value >>> 16) & 0xff;
    target[offset + 2] = (value >>> 8) & 0xff;
    target[offset + 3] = value & 0xff;
}

function readUint32BE(src: Uint8Array, offset: number): number {
    return (
        ((src[offset] << 24) |
            (src[offset + 1] << 16) |
            (src[offset + 2] << 8) |
            src[offset + 3]) >>>
        0
    );
}

/**
 * Losslessly insert or replace an Adobe XMP `iTXt` chunk inside a PNG buffer.
 */
export function embedXmpInPng(buffer: ArrayBuffer, metadata: EmbedMetadataInput): Uint8Array {
    const src = new Uint8Array(buffer);
    if (src.length < 8) throw new Error("Invalid PNG file");
    for (let i = 0; i < 8; i++) {
        if (src[i] !== PNG_SIGNATURE[i]) throw new Error("Invalid PNG signature");
    }

    const keywordBytes = textEncoder.encode(XMP_PNG_KEYWORD);
    const xmpBytes = textEncoder.encode(buildXmpPacket(metadata));
    // iTXt layout: keyword + \0 + compressionFlag(0) + compressionMethod(0) + langTag(\0) + translatedKeyword(\0) + utf8 text
    const chunkData = concatBytes([
        keywordBytes,
        new Uint8Array([0, 0, 0, 0, 0]),
        xmpBytes,
    ]);
    const chunkType = textEncoder.encode("iTXt");
    const newChunk = new Uint8Array(12 + chunkData.length);
    writeUint32BE(newChunk, 0, chunkData.length);
    newChunk.set(chunkType, 4);
    newChunk.set(chunkData, 8);
    writeUint32BE(newChunk, 8 + chunkData.length, crc32(chunkType, chunkData));

    const parts: Uint8Array[] = [src.subarray(0, 8)];
    let offset = 8;
    let inserted = false;

    while (offset + 8 <= src.length) {
        const len = readUint32BE(src, offset);
        const totalChunkLen = 12 + len;
        if (offset + totalChunkLen > src.length) {
            throw new Error("Corrupted PNG chunk length");
        }

        const type = String.fromCharCode(
            src[offset + 4],
            src[offset + 5],
            src[offset + 6],
            src[offset + 7]
        );
        const dataStart = offset + 8;

        const isExistingXmp =
            type === "iTXt" &&
            startsWithAscii(src, dataStart, `${XMP_PNG_KEYWORD}\0`);

        if (!isExistingXmp) {
            parts.push(src.subarray(offset, offset + totalChunkLen));
        }

        if (!inserted && type === "IHDR") {
            parts.push(newChunk);
            inserted = true;
        }

        offset += totalChunkLen;
        if (type === "IEND") break;
    }

    if (!inserted) {
        throw new Error("PNG is missing IHDR chunk");
    }

    return concatBytes(parts);
}

/**
 * Embed metadata into an SVG document by adding/updating `<title>`, `<desc>`,
 * and an XMP `<metadata>` block inside the root `<svg>` element.
 */
export function embedMetadataInSvg(svgText: string, metadata: EmbedMetadataInput): string {
    const svgOpenMatch = svgText.match(/<svg\b[^>]*>/i);
    if (!svgOpenMatch || svgOpenMatch.index === undefined) {
        throw new Error("Invalid SVG: missing <svg> root element");
    }
    if (svgOpenMatch[0].endsWith("/>")) {
        throw new Error("Invalid SVG: self-closing <svg/> element");
    }

    const insertPos = svgOpenMatch.index + svgOpenMatch[0].length;
    const before = svgText.slice(0, insertPos);
    let body = svgText.slice(insertPos);

    // Remove previous TagGen-managed metadata blocks so re-imports stay idempotent.
    body = body.replace(/\s*<title\s+id=["']taggen-title["']>[\s\S]*?<\/title>/gi, "");
    body = body.replace(/\s*<desc\s+id=["']taggen-desc["']>[\s\S]*?<\/desc>/gi, "");
    body = body.replace(/\s*<metadata\s+id=["']taggen-xmp["']>[\s\S]*?<\/metadata>/gi, "");

    const blocks: string[] = [];
    if (metadata.title?.trim()) {
        blocks.push(`<title id="taggen-title">${escapeXml(metadata.title.trim())}</title>`);
    }
    if (metadata.description?.trim()) {
        blocks.push(`<desc id="taggen-desc">${escapeXml(metadata.description.trim())}</desc>`);
    }
    blocks.push(`<metadata id="taggen-xmp">\n${buildXmpPacket(metadata)}\n</metadata>`);

    const updated = `${before}\n${blocks.join("\n")}${body}`;

    if (typeof DOMParser !== "undefined") {
        const parsed = new DOMParser().parseFromString(updated, "image/svg+xml");
        if (parsed.querySelector("parsererror")) {
            throw new Error("Updated SVG failed XML validation");
        }
    }

    return updated;
}

function getExtension(fileName: string): string {
    const dot = fileName.lastIndexOf(".");
    return dot >= 0 ? fileName.slice(dot).toLowerCase() : "";
}

/**
 * Embed title, description, and keywords directly into file bytes based on extension.
 * Supported formats: `.jpg`/`.jpeg` (EXIF + Windows XP tags + Adobe XMP),
 * `.png` (Adobe XMP `iTXt` chunk), and `.svg` (`<title>`, `<desc>`, XMP `<metadata>`).
 */
export function embedMetadataInFileBytes(
    fileName: string,
    buffer: ArrayBuffer,
    metadata: EmbedMetadataInput
): EmbedFileResult {
    const ext = getExtension(fileName);

    if (ext === ".jpg" || ext === ".jpeg") {
        let withExif = buffer;
        try {
            withExif = embedMetadataInJpeg(buffer, metadata);
        } catch {
            // Preserve original bytes if legacy EXIF segment cannot be parsed; XMP will still be embedded.
        }
        const withXmp = embedXmpInJpeg(withExif, metadata);
        return { status: "embedded", bytes: withXmp, mimeType: "image/jpeg" };
    }

    if (ext === ".png") {
        return {
            status: "embedded",
            bytes: embedXmpInPng(buffer, metadata),
            mimeType: "image/png",
        };
    }

    if (ext === ".svg") {
        const svgText = textDecoder.decode(new Uint8Array(buffer));
        const updatedSvg = embedMetadataInSvg(svgText, metadata);
        return {
            status: "embedded",
            bytes: textEncoder.encode(updatedSvg),
            mimeType: "image/svg+xml",
        };
    }

    return {
        status: "unsupported",
        reason: `Direct write not supported for ${ext || "this"} files`,
    };
}
