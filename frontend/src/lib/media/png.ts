import { FILE_CONSTANTS } from '@/lib/constants';

/**
 * Detects whether a PNG file actually contains an alpha (transparency) channel
 * by reading the IHDR color type from the PNG header.
 *
 * PNG color types:
 *   0 = grayscale
 *   2 = truecolor (RGB)
 *   3 = indexed (palette)
 *   4 = grayscale + alpha
 *   6 = truecolor + alpha (RGBA)
 */
export const detectPngAlpha = async (file: Blob | File): Promise<boolean> => {
    try {
        const slice = file.slice(0, 33);
        const buffer = await slice.arrayBuffer();
        const bytes = new Uint8Array(buffer);

        if (bytes.length < 26) return false;

        // PNG signature: 89 50 4E 47 0D 0A 1A 0A
        const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
        for (let i = 0; i < 8; i++) {
            if (bytes[i] !== signature[i]) return false;
        }

        // IHDR data starts at offset 16:
        // width (4) + height (4) + bit depth (1) => color type at offset 25.
        const colorType = bytes[25];
        return colorType === 4 || colorType === 6;
    } catch {
        // If detection fails, keep the safe PNG default (assume alpha).
        return true;
    }
};

export const compressPng = async (file: Blob | File, maxWidth = FILE_CONSTANTS.MAX_WIDTH, quality = FILE_CONSTANTS.COMPRESSION_QUALITY): Promise<Blob> => {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.src = URL.createObjectURL(file);
        img.onload = () => {
            const canvas = document.createElement("canvas");
            let width = img.width;
            let height = img.height;

            if (width > maxWidth) {
                height = Math.round((height * maxWidth) / width);
                width = maxWidth;
            }

            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext("2d");
            if (!ctx) {
                URL.revokeObjectURL(img.src);
                reject(new Error("Failed to get canvas context"));
                return;
            }

            ctx.clearRect(0, 0, width, height);
            ctx.drawImage(img, 0, 0, width, height);

            canvas.toBlob(
                (blob) => {
                    URL.revokeObjectURL(img.src);
                    if (blob) resolve(blob);
                    else reject(new Error("PNG compression failed"));
                },
                "image/png",
                quality
            );
        };
        img.onerror = (e) => {
            URL.revokeObjectURL(img.src);
            reject(e);
        };
    });
};

/**
 * Composites a PNG's alpha channel onto an opaque white background.
 *
 * Vision providers decode PNG transparency against black, so a raw transparent
 * PNG reaches the model as a subject on a black backdrop and gets described as
 * one. Flattening onto white first keeps the subject readable while the prompt
 * still marks it as an isolated graphic. Used only for the AI payload, so the
 * stored original keeps its transparency.
 */
export const flattenPngOntoWhite = async (file: Blob | File): Promise<Blob> => {
    return new Promise((resolve, reject) => {
        const img = new Image();
        const url = URL.createObjectURL(file);
        img.src = url;

        img.onload = () => {
            const canvas = document.createElement("canvas");
            canvas.width = img.width;
            canvas.height = img.height;
            const ctx = canvas.getContext("2d");

            if (!ctx) {
                URL.revokeObjectURL(url);
                reject(new Error("Failed to get canvas context"));
                return;
            }

            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0);

            canvas.toBlob(
                (blob) => {
                    URL.revokeObjectURL(url);
                    if (blob) resolve(blob);
                    else reject(new Error("PNG flatten failed"));
                },
                "image/png"
            );
        };

        img.onerror = (e) => {
            URL.revokeObjectURL(url);
            reject(e);
        };
    });
};

export const createPngThumbnailDataUrl = async (file: Blob | File, maxWidth = 300): Promise<string> => {
    return new Promise((resolve, reject) => {
        const img = new Image();
        const url = URL.createObjectURL(file);
        img.src = url;

        img.onload = () => {
            let width = img.width;
            let height = img.height;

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
                reject(new Error("Failed to get canvas context"));
                return;
            }

            const tile = 16;
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, width, height);
            ctx.fillStyle = "#e5e7eb";
            for (let y = 0; y < height; y += tile) {
                for (let x = 0; x < width; x += tile) {
                    if (((x / tile) + (y / tile)) % 2 === 0) {
                        ctx.fillRect(x, y, tile, tile);
                    }
                }
            }

            ctx.drawImage(img, 0, 0, width, height);
            URL.revokeObjectURL(url);
            resolve(canvas.toDataURL("image/png"));
        };

        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error("Failed to load image"));
        };
    });
};