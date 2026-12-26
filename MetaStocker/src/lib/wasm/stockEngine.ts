/**
 * Meta Stocker Client-Side Image Engine
 * 100% Client-Side execution. 0% Server load.
 *
 * Capabilities:
 * - High-precision Lanczos3 image downsampling for AI vision
 * - 64-bit Perceptual visual hashing (dHash) for duplicate detection
 * - Fast SHA-256 binary checksums
 */

/** Number of output rows processed per resampling pass (bounds temporary memory). */
const BAND_HEIGHT = 64;

function toHex(bytes: Uint8Array): string {
    let out = "";
    for (let i = 0; i < bytes.length; i++) {
        out += bytes[i].toString(16).padStart(2, "0");
    }
    return out;
}

/**
 * Computes SHA256 of any binary buffer using the Web Crypto API.
 */
export async function computeSha256(bytes: Uint8Array): Promise<string> {
    const hash = await crypto.subtle.digest("SHA-256", bytes as unknown as BufferSource);
    return toHex(new Uint8Array(hash));
}

/**
 * Computes 64-bit difference hash (dHash) from image RGBA pixel data.
 * Downsamples the image to a 9x8 luminance grid and compares adjacent columns.
 */
export function computeDHash(
    rgba: Uint8ClampedArray | Uint8Array,
    width: number,
    height: number
): bigint {
    if (width === 0 || height === 0) return BigInt(0);

    const grid = new Float32Array(9 * 8);
    const cellW = width / 9;
    const cellH = height / 8;

    for (let row = 0; row < 8; row++) {
        const yStart = Math.floor(row * cellH);
        const yEnd = Math.min(Math.floor((row + 1) * cellH), height);
        const hSpan = Math.max(yEnd - yStart, 1);

        for (let col = 0; col < 9; col++) {
            const xStart = Math.floor(col * cellW);
            const xEnd = Math.min(Math.floor((col + 1) * cellW), width);
            const wSpan = Math.max(xEnd - xStart, 1);

            let sumLuma = 0;
            for (let y = yStart; y < yEnd; y++) {
                const rowOffset = y * width * 4;
                for (let x = xStart; x < xEnd; x++) {
                    const idx = rowOffset + x * 4;
                    // Rec. 601 perceptual luminance
                    sumLuma += 0.299 * rgba[idx] + 0.587 * rgba[idx + 1] + 0.114 * rgba[idx + 2];
                }
            }

            grid[row * 9 + col] = sumLuma / (hSpan * wSpan);
        }
    }

    let hash = BigInt(0);
    let bitIndex = 0;
    for (let row = 0; row < 8; row++) {
        for (let col = 0; col < 8; col++) {
            if (grid[row * 9 + col] > grid[row * 9 + col + 1]) {
                hash |= BigInt(1) << BigInt(bitIndex);
            }
            bitIndex++;
        }
    }
    return hash;
}

/**
 * Compares two visual hashes using Hamming distance.
 * Returns difference in bits (0 to 64).
 * <= 5 indicates visual duplicate or minor crop/edit.
 */
export function compareDHashes(hashA: bigint, hashB: bigint): number {
    let diff = hashA ^ hashB;
    let count = 0;
    while (diff > BigInt(0)) {
        count += Number(diff & BigInt(1));
        diff >>= BigInt(1);
    }
    return count;
}

/**
 * Formats a 64-bit BigInt hash as a 16-character hex string.
 */
export function formatDHash(hash: bigint): string {
    return hash.toString(16).padStart(16, "0");
}

function sinc(x: number): number {
    if (Math.abs(x) < 1e-5) return 1;
    const px = Math.PI * x;
    return Math.sin(px) / px;
}

function lanczos3Kernel(x: number): number {
    const ax = Math.abs(x);
    if (ax >= 3) return 0;
    return sinc(ax) * sinc(ax / 3);
}

/**
 * High-precision Lanczos-3 RGBA resampler.
 * Two-pass separable convolution (horizontal, then vertical). Output rows are
 * processed in bands so temporary memory stays bounded on large photos.
 */
export function lanczos3Resample(
    srcRgba: Uint8ClampedArray | Uint8Array,
    srcW: number,
    srcH: number,
    dstW: number,
    dstH: number
): Uint8ClampedArray {
    if (srcW === 0 || srcH === 0 || dstW === 0 || dstH === 0) {
        return new Uint8ClampedArray(0);
    }

    const xScale = srcW / dstW;
    const yScale = srcH / dstH;
    const rx = Math.ceil(3 * Math.max(xScale, 1));
    const ry = Math.ceil(3 * Math.max(yScale, 1));
    const tempRowLength = dstW * 4;
    const dst = new Uint8ClampedArray(dstW * dstH * 4);

    for (let bandStart = 0; bandStart < dstH; bandStart += BAND_HEIGHT) {
        const bandEnd = Math.min(bandStart + BAND_HEIGHT, dstH);

        // Source rows needed for this band of output rows
        const firstCenter = (bandStart + 0.5) * yScale - 0.5;
        const lastCenter = (bandEnd - 1 + 0.5) * yScale - 0.5;
        const srcRowStart = Math.max(Math.floor(firstCenter) - ry, 0);
        const srcRowEnd = Math.min(Math.ceil(lastCenter) + ry, srcH - 1);
        const rowCount = srcRowEnd - srcRowStart + 1;
        const temp = new Float32Array(rowCount * tempRowLength);

        // Pass 1: horizontal convolution (srcW -> dstW) for the needed rows
        for (let sy = srcRowStart; sy <= srcRowEnd; sy++) {
            const srcRow = sy * srcW * 4;
            const tempRow = (sy - srcRowStart) * tempRowLength;

            for (let dx = 0; dx < dstW; dx++) {
                const centerX = (dx + 0.5) * xScale - 0.5;
                let sumR = 0;
                let sumG = 0;
                let sumB = 0;
                let sumA = 0;
                let weightSum = 0;

                const startX = Math.max(Math.floor(centerX) - rx, 0);
                const endX = Math.min(Math.ceil(centerX) + rx, srcW - 1);
                const scaleX = Math.max(xScale, 1);

                for (let sx = startX; sx <= endX; sx++) {
                    const dist = (sx - centerX) / scaleX;
                    const w = lanczos3Kernel(dist);
                    if (Math.abs(w) > 1e-6) {
                        const idx = srcRow + sx * 4;
                        sumR += srcRgba[idx] * w;
                        sumG += srcRgba[idx + 1] * w;
                        sumB += srcRgba[idx + 2] * w;
                        sumA += srcRgba[idx + 3] * w;
                        weightSum += w;
                    }
                }

                const invW = Math.abs(weightSum) > 1e-6 ? 1 / weightSum : 1;
                const tIdx = tempRow + dx * 4;
                temp[tIdx] = sumR * invW;
                temp[tIdx + 1] = sumG * invW;
                temp[tIdx + 2] = sumB * invW;
                temp[tIdx + 3] = sumA * invW;
            }
        }

        // Pass 2: vertical convolution (srcH -> dstH) for the band
        const scaleY = Math.max(yScale, 1);
        for (let dy = bandStart; dy < bandEnd; dy++) {
            const centerY = (dy + 0.5) * yScale - 0.5;
            const startY = Math.max(Math.floor(centerY) - ry, 0);
            const endY = Math.min(Math.ceil(centerY) + ry, srcH - 1);
            const dstRow = dy * dstW * 4;

            for (let dx = 0; dx < dstW; dx++) {
                let sumR = 0;
                let sumG = 0;
                let sumB = 0;
                let sumA = 0;
                let weightSum = 0;

                for (let sy = startY; sy <= endY; sy++) {
                    const dist = (sy - centerY) / scaleY;
                    const w = lanczos3Kernel(dist);
                    if (Math.abs(w) > 1e-6) {
                        const idx = (sy - srcRowStart) * tempRowLength + dx * 4;
                        sumR += temp[idx] * w;
                        sumG += temp[idx + 1] * w;
                        sumB += temp[idx + 2] * w;
                        sumA += temp[idx + 3] * w;
                        weightSum += w;
                    }
                }

                const invW = Math.abs(weightSum) > 1e-6 ? 1 / weightSum : 1;
                const outIdx = dstRow + dx * 4;
                dst[outIdx] = Math.round(Math.min(Math.max(sumR * invW, 0), 255));
                dst[outIdx + 1] = Math.round(Math.min(Math.max(sumG * invW, 0), 255));
                dst[outIdx + 2] = Math.round(Math.min(Math.max(sumB * invW, 0), 255));
                dst[outIdx + 3] = Math.round(Math.min(Math.max(sumA * invW, 0), 255));
            }
        }
    }

    return dst;
}

/**
 * High-Level Client-Side Function:
 * Resamples an image Blob using Lanczos3 downscaling to maxDim (e.g. 1024px).
 * Yields sharp microstock textures and details for vision AI models.
 */
export async function resampleImageBlobForAI(
    blob: Blob,
    maxDim = 1024,
    quality = 0.85
): Promise<Blob> {
    try {
        const bmp = await createImageBitmap(blob);
        const { width: srcW, height: srcH } = bmp;

        let dstW = srcW;
        let dstH = srcH;
        if (dstW > maxDim || dstH > maxDim) {
            if (dstW > dstH) {
                dstH = Math.round((dstH * maxDim) / dstW);
                dstW = maxDim;
            } else {
                dstW = Math.round((dstW * maxDim) / dstH);
                dstH = maxDim;
            }
        } else {
            // Already within limit
            bmp.close();
            return blob;
        }

        // Get source pixel data
        const canvas = document.createElement("canvas");
        canvas.width = srcW;
        canvas.height = srcH;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) {
            bmp.close();
            return blob;
        }

        ctx.drawImage(bmp, 0, 0);
        bmp.close();

        const srcData = ctx.getImageData(0, 0, srcW, srcH);

        // Lanczos3 convolution on the raw pixels
        const resampledRgba = lanczos3Resample(srcData.data, srcW, srcH, dstW, dstH);

        // Put resampled pixels into destination canvas
        const dstCanvas = document.createElement("canvas");
        dstCanvas.width = dstW;
        dstCanvas.height = dstH;
        const dstCtx = dstCanvas.getContext("2d");
        if (!dstCtx) return blob;

        const imgData = new ImageData(resampledRgba as any, dstW, dstH);
        dstCtx.putImageData(imgData, 0, 0);

        return await new Promise<Blob>((resolve, reject) => {
            dstCanvas.toBlob(
                (out) => (out ? resolve(out) : reject(new Error("Blob creation failed"))),
                "image/jpeg",
                quality
            );
        });
    } catch (err) {
        console.warn("[Image engine] Resample error, falling back to standard canvas:", err);
        return blob;
    }
}

/**
 * Computes visual perceptual hash for an entire image Blob.
 */
export async function computeBlobVisualHash(blob: Blob): Promise<string> {
    try {
        const bmp = await createImageBitmap(blob);
        const canvas = document.createElement("canvas");
        // Sample small 180x180 thumbnail for ultra-fast dHash matrix computation
        const sampleSize = 180;
        canvas.width = sampleSize;
        canvas.height = sampleSize;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) {
            bmp.close();
            return "";
        }

        ctx.drawImage(bmp, 0, 0, sampleSize, sampleSize);
        bmp.close();

        const imgData = ctx.getImageData(0, 0, sampleSize, sampleSize);
        return formatDHash(computeDHash(imgData.data, sampleSize, sampleSize));
    } catch {
        return "";
    }
}
