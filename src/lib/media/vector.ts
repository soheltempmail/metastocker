import { FILE_CONSTANTS } from '@/lib/constants';
import { convertWithBrowserGhostscript } from './ghostscript';

// Vector files (EPS/AI) cannot be rendered as <img> natively, so we render a styled PNG canvas thumbnail.
export const createVectorThumbnail = (fileName: string): string => {
    const ext = fileName.substring(fileName.lastIndexOf(".") + 1).toUpperCase();
    const label = ext === "AI" || ext === "EPS" ? ext : "VECTOR";
    const isEps = label === "EPS";
    const bgColor = isEps ? "#dc2626" : "#7c3aed";
    const safeName = fileName.replace(/[<>&"]/g, "").slice(0, 28) || "Vector file";

    if (typeof document !== "undefined") {
        try {
            const canvas = document.createElement("canvas");
            canvas.width = 320;
            canvas.height = 200;
            const ctx = canvas.getContext("2d");
            if (ctx) {
                const grad = ctx.createLinearGradient(0, 0, 320, 200);
                grad.addColorStop(0, bgColor);
                grad.addColorStop(1, isEps ? "#991b1b" : "#4c1d95");
                ctx.fillStyle = grad;
                ctx.fillRect(0, 0, 320, 200);

                ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
                ctx.beginPath();
                ctx.arc(240, 50, 65, 0, Math.PI * 2);
                ctx.fill();

                ctx.fillStyle = "rgba(255, 255, 255, 0.2)";
                if (typeof ctx.roundRect === "function") {
                    ctx.beginPath();
                    ctx.roundRect(110, 40, 100, 60, 12);
                    ctx.fill();
                } else {
                    ctx.fillRect(110, 40, 100, 60);
                }

                ctx.fillStyle = "#ffffff";
                ctx.font = "bold 28px system-ui, sans-serif";
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.fillText(label, 160, 70);

                ctx.font = "bold 11px system-ui, sans-serif";
                ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
                ctx.fillText("VECTOR FILE", 160, 122);

                ctx.font = "12px system-ui, sans-serif";
                ctx.fillStyle = "rgba(255, 255, 255, 0.95)";
                ctx.fillText(safeName, 160, 165);

                return canvas.toDataURL("image/png");
            }
        } catch {
            // fallback
        }
    }

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200" viewBox="0 0 320 200"><rect width="320" height="200" fill="${bgColor}"/><text x="160" y="100" font-size="28" font-weight="bold" fill="#ffffff" text-anchor="middle" font-family="sans-serif">${label}</text><text x="160" y="150" font-size="12" fill="#ffffff" text-anchor="middle" font-family="sans-serif">${safeName}</text></svg>`;
    return `data:image/svg+xml;base64,${typeof btoa !== "undefined" ? btoa(unescape(encodeURIComponent(svg))) : ""}`;
};

export const isVectorFile = (file: File | { name?: string; fileName?: string } | string): boolean => {
    let name = "";
    if (typeof file === "string") {
        name = file;
    } else if (file && "fileName" in file && typeof file.fileName === "string") {
        name = file.fileName;
    } else if (file && "name" in file && typeof file.name === "string") {
        name = file.name;
    }
    const ext = "." + (name.split(".").pop() || "").toLowerCase();
    return (FILE_CONSTANTS.SUPPORTED_VECTOR_EXTENSIONS as readonly string[]).includes(ext);
};

export const renderPostScriptVectorToSvg = (psText: string): string | null => {
    try {
        const bboxMatch = psText.match(/%%(?:HiRes)?BoundingBox:\s*(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/i);
        let minX = 0, minY = 0, maxX = 500, maxY = 500;
        if (bboxMatch) {
            minX = parseFloat(bboxMatch[1]);
            minY = parseFloat(bboxMatch[2]);
            maxX = parseFloat(bboxMatch[3]);
            maxY = parseFloat(bboxMatch[4]);
        }

        // Tokenize PostScript stream (removing comments)
        const cleanPs = psText.replace(/%[^\r\n]*/g, ' ');
        const tokens = cleanPs.split(/\s+/).filter(t => t.length > 0);

        const elements: string[] = [];
        const stack: number[] = [];
        let fillColor = '#1e293b';
        const strokeColor = '#000000';
        let currentPath = '';
        let currentX = 0, currentY = 0;
        let pathHasContent = false;

        let pathMinX = Infinity, pathMinY = Infinity, pathMaxX = -Infinity, pathMaxY = -Infinity;

        const trackPoint = (x: number, y: number) => {
            if (!isNaN(x) && isFinite(x)) {
                if (x < pathMinX) pathMinX = x;
                if (x > pathMaxX) pathMaxX = x;
            }
            if (!isNaN(y) && isFinite(y)) {
                if (y < pathMinY) pathMinY = y;
                if (y > pathMaxY) pathMaxY = y;
            }
        };

        const maxTokens = Math.min(tokens.length, 150000);
        for (let i = 0; i < maxTokens; i++) {
            const token = tokens[i];
            const num = parseFloat(token);

            if (!isNaN(num) && /^-?\d+(?:\.\d+)?$/.test(token)) {
                stack.push(num);
                if (stack.length > 20) stack.shift();
                continue;
            }

            const op = token.toLowerCase();

            // Color operators
            if (op === 'rg' || op === '_rg' || op === 'setrgbcolor') {
                if (stack.length >= 3) {
                    const b = Math.round(stack.pop()! * 255);
                    const g = Math.round(stack.pop()! * 255);
                    const r = Math.round(stack.pop()! * 255);
                    fillColor = `rgb(${r},${g},${b})`;
                }
                continue;
            }

            if (op === 'k' || op === '_k' || op === 'setcmykcolor') {
                if (stack.length >= 4) {
                    const k = stack.pop()!, y = stack.pop()!, m = stack.pop()!, c = stack.pop()!;
                    const r = Math.round(255 * (1 - c) * (1 - k));
                    const g = Math.round(255 * (1 - m) * (1 - k));
                    const b = Math.round(255 * (1 - y) * (1 - k));
                    fillColor = `rgb(${r},${g},${b})`;
                }
                continue;
            }

            if (op === 'g' || op === '_g' || op === 'setgray') {
                if (stack.length >= 1) {
                    const val = Math.round(stack.pop()! * 255);
                    fillColor = `rgb(${val},${val},${val})`;
                }
                continue;
            }

            // Moveto (m / _m / moveto)
            if (op === 'm' || op === '_m' || op === 'moveto') {
                if (stack.length >= 2) {
                    currentY = stack.pop()!;
                    currentX = stack.pop()!;
                    trackPoint(currentX, currentY);
                    currentPath += ` M ${currentX} ${currentY}`;
                    pathHasContent = true;
                }
                continue;
            }

            // Lineto (l / _l / lineto)
            if (op === 'l' || op === '_l' || op === 'lineto') {
                if (stack.length >= 2) {
                    currentY = stack.pop()!;
                    currentX = stack.pop()!;
                    trackPoint(currentX, currentY);
                    currentPath += ` L ${currentX} ${currentY}`;
                    pathHasContent = true;
                }
                continue;
            }

            // Curveto (c / _c / curveto)
            if (op === 'c' || op === '_c' || op === 'curveto') {
                if (stack.length >= 6) {
                    const y3 = stack.pop()!, x3 = stack.pop()!;
                    const y2 = stack.pop()!, x2 = stack.pop()!;
                    const y1 = stack.pop()!, x1 = stack.pop()!;
                    trackPoint(x1, y1); trackPoint(x2, y2); trackPoint(x3, y3);
                    currentPath += ` C ${x1} ${y1}, ${x2} ${y2}, ${x3} ${y3}`;
                    currentX = x3; currentY = y3;
                    pathHasContent = true;
                }
                continue;
            }

            // Curveto v (v / _v)
            if (op === 'v' || op === '_v') {
                if (stack.length >= 4) {
                    const y3 = stack.pop()!, x3 = stack.pop()!;
                    const y2 = stack.pop()!, x2 = stack.pop()!;
                    trackPoint(x2, y2); trackPoint(x3, y3);
                    currentPath += ` C ${currentX} ${currentY}, ${x2} ${y2}, ${x3} ${y3}`;
                    currentX = x3; currentY = y3;
                    pathHasContent = true;
                }
                continue;
            }

            // Curveto y (y / _y)
            if (op === 'y' || op === '_y') {
                if (stack.length >= 4) {
                    const y3 = stack.pop()!, x3 = stack.pop()!;
                    const y1 = stack.pop()!, x1 = stack.pop()!;
                    trackPoint(x1, y1); trackPoint(x3, y3);
                    currentPath += ` C ${x1} ${y1}, ${x3} ${y3}, ${x3} ${y3}`;
                    currentX = x3; currentY = y3;
                    pathHasContent = true;
                }
                continue;
            }

            // Rect (re / _re)
            if (op === 're' || op === '_re') {
                if (stack.length >= 4) {
                    const rh = stack.pop()!, rw = stack.pop()!;
                    const ry = stack.pop()!, rx = stack.pop()!;
                    trackPoint(rx, ry); trackPoint(rx + rw, ry + rh);
                    currentPath += ` M ${rx} ${ry} h ${rw} v ${rh} h -${rw} Z`;
                    pathHasContent = true;
                }
                continue;
            }

            // Closepath (h / _h / closepath)
            if (op === 'h' || op === '_h' || op === 'closepath') {
                currentPath += ' Z';
                continue;
            }

            // Show text (show / ashow)
            if (op === 'show' || op === 'ashow' || op === 'stringwidth') {
                const lastToken = tokens[i - 1];
                if (lastToken && lastToken.startsWith('(') && lastToken.endsWith(')')) {
                    const textStr = lastToken.slice(1, -1);
                    trackPoint(currentX, currentY);
                    elements.push(`<text x="${currentX}" y="${currentY}" font-size="28" font-family="sans-serif" font-weight="bold" fill="${fillColor}">${textStr}</text>`);
                }
                continue;
            }

            // Fill (f / _f / fill / eofill / b / B / f*)
            if (op === 'f' || op === '_f' || op === 'fill' || op === 'eofill' || op === 'b' || op === 'b*' || op === 'f*') {
                if (pathHasContent && currentPath) {
                    const isWhite = fillColor === 'rgb(255,255,255)' || fillColor === '#ffffff';
                    elements.push(`<path d="${currentPath.trim()}" fill="${fillColor}" ${isWhite ? 'opacity="0.3"' : ''} />`);
                    currentPath = '';
                    pathHasContent = false;
                }
                continue;
            }

            // Stroke (s / _s / stroke)
            if (op === 's' || op === '_s' || op === 'stroke') {
                if (pathHasContent && currentPath) {
                    elements.push(`<path d="${currentPath.trim()}" fill="none" stroke="${strokeColor}" stroke-width="1.5" />`);
                    currentPath = '';
                    pathHasContent = false;
                }
                continue;
            }

            // Newpath (n / N / _n / newpath)
            if (op === 'n' || op === '_n' || op === 'newpath') {
                currentPath = '';
                pathHasContent = false;
                stack.length = 0;
                continue;
            }
        }

        if (elements.length === 0) return null;

        const effectiveMinX = bboxMatch ? Math.min(minX, isFinite(pathMinX) ? pathMinX : minX) : (isFinite(pathMinX) ? pathMinX : minX);
        const effectiveMaxX = bboxMatch ? Math.max(maxX, isFinite(pathMaxX) ? pathMaxX : maxX) : (isFinite(pathMaxX) ? pathMaxX : maxX);
        const effectiveMinY = bboxMatch ? Math.min(minY, isFinite(pathMinY) ? pathMinY : minY) : (isFinite(pathMinY) ? pathMinY : minY);
        const effectiveMaxY = bboxMatch ? Math.max(maxY, isFinite(pathMaxY) ? pathMaxY : maxY) : (isFinite(pathMaxY) ? pathMaxY : maxY);

        const pad = 15;
        const viewX = effectiveMinX - pad;
        const viewY = effectiveMinY - pad;
        const viewW = Math.max(10, (effectiveMaxX - effectiveMinX) + (pad * 2));
        const viewH = Math.max(10, (effectiveMaxY - effectiveMinY) + (pad * 2));

        return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewX} ${viewY} ${viewW} ${viewH}" width="100%" height="100%">
  <rect x="${viewX}" y="${viewY}" width="${viewW}" height="${viewH}" fill="#ffffff" />
  <g transform="translate(0, ${effectiveMaxY + effectiveMinY}) scale(1, -1)">
    ${elements.join('\n    ')}
  </g>
</svg>`;
    } catch {
        return null;
    }
};

export const extractEmbeddedVectorPreview = (arrayBuffer: ArrayBuffer): Blob | null => {
    try {
        const u8 = new Uint8Array(arrayBuffer);
        const len = u8.length;
        if (len < 32) return null;

        // 1. Full buffer search for valid embedded JPEG magic (0xFF, 0xD8, 0xFF)
        for (let i = 0; i < len - 4; i++) {
            if (u8[i] === 0xFF && u8[i + 1] === 0xD8 && u8[i + 2] === 0xFF) {
                const fourth = u8[i + 3];
                // Valid JPEG markers after SOI: E0 (JFIF), E1 (EXIF), EE (Adobe), DB (DQT), C0/C2 (SOF)
                if ([0xE0, 0xE1, 0xEE, 0xDB, 0xC0, 0xC1, 0xC2, 0xC4, 0xE2, 0xFE].includes(fourth)) {
                    for (let j = i + 100; j < Math.min(len - 2, i + 15000000); j++) {
                        if (u8[j] === 0xFF && u8[j + 1] === 0xD9) {
                            const jpegData = u8.subarray(i, j + 2);
                            if (jpegData.length >= 1500) {
                                return new Blob([jpegData], { type: "image/jpeg" });
                            }
                        }
                    }
                }
            }
        }

        // 2. Full buffer search for embedded PNG magic
        for (let i = 0; i < len - 8; i++) {
            if (u8[i] === 0x89 && u8[i + 1] === 0x50 && u8[i + 2] === 0x4E && u8[i + 3] === 0x47 &&
                u8[i + 4] === 0x0D && u8[i + 5] === 0x0A && u8[i + 6] === 0x1A && u8[i + 7] === 0x0A) {
                for (let j = i + 8; j < Math.min(len - 8, i + 15000000); j++) {
                    if (u8[j] === 0x49 && u8[j + 1] === 0x45 && u8[j + 2] === 0x4E && u8[j + 3] === 0x44) {
                        const pngData = u8.subarray(i, j + 8);
                        if (pngData.length >= 1500) {
                            return new Blob([pngData], { type: "image/png" });
                        }
                    }
                }
            }
        }

        // 3. Check DOS EPS Header (0xC5, 0xD0, 0xD3, 0xC6) for embedded TIFF
        if (u8[0] === 0xC5 && u8[1] === 0xD0 && u8[2] === 0xD3 && u8[3] === 0xC6) {
            const dv = new DataView(arrayBuffer);
            const tiffPos = dv.getUint32(20, true);
            const tiffLen = dv.getUint32(24, true);
            if (tiffPos > 0 && tiffLen > 0 && tiffPos + tiffLen <= len) {
                const tiffBytes = u8.subarray(tiffPos, tiffPos + tiffLen);
                for (let i = 0; i < tiffBytes.length - 4; i++) {
                    if (tiffBytes[i] === 0xFF && tiffBytes[i + 1] === 0xD8 && tiffBytes[i + 2] === 0xFF) {
                        for (let j = i + 10; j < tiffBytes.length - 2; j++) {
                            if (tiffBytes[j] === 0xFF && tiffBytes[j + 1] === 0xD9) {
                                return new Blob([tiffBytes.subarray(i, j + 2)], { type: "image/jpeg" });
                            }
                        }
                    }
                }
            }
        }

        // 4. Try parsing PostScript vector tokens to SVG
        const decoder = new TextDecoder("utf-8", { fatal: false });
        const psText = decoder.decode(u8.subarray(0, Math.min(len, 2000000)));
        const svgStr = renderPostScriptVectorToSvg(psText);
        if (svgStr) {
            return new Blob([svgStr], { type: "image/svg+xml" });
        }
    } catch {
        // Safe fallback
    }
    return null;
};

// Draw any image blob (embedded EPS/AI preview, PNG, or parsed SVG) onto a
// white canvas and encode it as JPEG. Runs entirely in the browser.
export const rasterizeToJpeg = (source: Blob, maxWidth = 1200, quality = 0.85): Promise<Blob | null> => {
    return new Promise((resolve) => {
        const url = URL.createObjectURL(source);
        const img = new Image();

        img.onload = () => {
            let width = img.naturalWidth || img.width;
            let height = img.naturalHeight || img.height;
            if (!width || !height) {
                URL.revokeObjectURL(url);
                resolve(null);
                return;
            }
            if (width > maxWidth) {
                height = Math.round((height * maxWidth) / width);
                width = maxWidth;
            }

            const canvas = document.createElement("canvas");
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext("2d");
            if (!ctx) {
                URL.revokeObjectURL(url);
                resolve(null);
                return;
            }

            // JPEG has no alpha channel, so flatten transparency onto white.
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, width, height);
            ctx.drawImage(img, 0, 0, width, height);
            URL.revokeObjectURL(url);

            canvas.toBlob((blob) => resolve(blob), "image/jpeg", quality);
        };

        img.onerror = () => {
            URL.revokeObjectURL(url);
            resolve(null);
        };

        img.src = url;
    });
};

// Rasterize an SVG to JPEG for grid previews and vision providers. SVGs that
// declare only a viewBox often rasterize at 0x0, so derive width/height from it
// before drawing; transparency is flattened onto white by rasterizeToJpeg.
export const rasterizeSvgToJpeg = async (source: Blob, maxWidth = 1024, quality = 0.85): Promise<Blob | null> => {
    try {
        const text = await source.text();
        const doc = new DOMParser().parseFromString(text, "image/svg+xml");
        const svg = doc.documentElement;
        if (svg && svg.tagName.toLowerCase() === "svg") {
            const viewBox = svg.getAttribute("viewBox");
            const parts = viewBox ? viewBox.split(/[\s,]+/).map(Number) : [];
            if (!svg.getAttribute("width") && parts.length === 4 && parts[2] > 0) {
                svg.setAttribute("width", String(parts[2]));
            }
            if (!svg.getAttribute("height") && parts.length === 4 && parts[3] > 0) {
                svg.setAttribute("height", String(parts[3]));
            }
            const normalized = new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" });
            const result = await rasterizeToJpeg(normalized, maxWidth, quality);
            if (result) return result;
        }
    } catch {
        // Fall back to rasterizing the original blob below.
    }
    return rasterizeToJpeg(source, maxWidth, quality);
};

// Convert EPS/AI to a JPEG preview. Fast path: a raster preview embedded in the
// file (some EPS/AI carry one) drawn to JPEG locally. Otherwise the PostScript/PDF
// is rendered with WebAssembly Ghostscript. Both paths run entirely in the
// browser, so the uploaded file is never sent to a server or cloud store.
export const convertVectorToJpeg = async (file: File): Promise<Blob | null> => {
    try {
        const arrayBuffer = await file.arrayBuffer();
        const embeddedPreview = extractEmbeddedVectorPreview(arrayBuffer);
        // Only trust an embedded raster preview. The SVG that the parser produces
        // as a last resort is crude, so let Ghostscript render those properly.
        if (embeddedPreview && embeddedPreview.type !== "image/svg+xml") {
            if (embeddedPreview.type === "image/jpeg") return embeddedPreview;
            const rasterized = await rasterizeToJpeg(embeddedPreview);
            if (rasterized) return rasterized;
        }

        return await convertWithBrowserGhostscript(arrayBuffer);
    } catch {
        return null;
    }
};