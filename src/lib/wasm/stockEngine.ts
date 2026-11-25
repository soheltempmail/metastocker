/**
 * Meta Stocker Client-Side Rust WebAssembly Engine
 * 100% Client-Side execution. 0% Server load.
 *
 * Capabilities:
 * - High-precision Lanczos3 image downsampling for AI vision
 * - 64-bit Perceptual visual hashing (dHash) for duplicate detection
 * - Fast SHA-256 binary checksums
 */

interface RustWasmExports {
    memory: WebAssembly.Memory;
    alloc: (size: number) => number;
    dealloc: (ptr: number, size: number) => void;
    sha256_bytes: (inputPtr: number, inputLen: number, outputPtr: number) => number;
    compute_dhash: (rgbaPtr: number, width: number, height: number) => bigint;
    dhash_distance: (hashA: bigint, hashB: bigint) => number;
    lanczos3_resample_rgba: (
        srcPtr: number,
        srcW: number,
        srcH: number,
        dstPtr: number,
        dstW: number,
        dstH: number
    ) => number;
}

let wasmInstance: WebAssembly.Instance | null = null;
let wasmExports: RustWasmExports | null = null;
let initPromise: Promise<boolean> | null = null;

export async function initStockWasm(): Promise<boolean> {
    if (wasmExports) return true;
    if (initPromise) return initPromise;

    initPromise = (async () => {
        try {
            const res = await fetch("/rust-wasm.wasm", { cache: "force-cache" });
            if (!res.ok) return false;
            const bytes = await res.arrayBuffer();
            const instantiated = await WebAssembly.instantiate(bytes, {});
            wasmInstance = instantiated.instance;
            wasmExports = wasmInstance.exports as unknown as RustWasmExports;
            return true;
        } catch (err) {
            console.warn("[Rust WASM] Could not load WASM module, fallback available:", err);
            return false;
        }
    })();

    return initPromise;
}

/**
 * Computes SHA256 of any binary buffer using Rust WASM.
 */
export async function computeWasmSha256(bytes: Uint8Array): Promise<string> {
    const ok = await initStockWasm();
    if (!ok || !wasmExports) {
        // Fallback to Web Crypto
        const hash = await crypto.subtle.digest("SHA-256", bytes as unknown as BufferSource);
        return Array.from(new Uint8Array(hash))
            .map((b) => b.toString(16).padStart(2, "0"))
            .join("");
    }

    const { memory, alloc, dealloc, sha256_bytes } = wasmExports;
    const len = bytes.length;
    const inputPtr = alloc(len);
    const outputPtr = alloc(65);

    try {
        new Uint8Array(memory.buffer, inputPtr, len).set(bytes);
        sha256_bytes(inputPtr, len, outputPtr);
        const hexBytes = new Uint8Array(memory.buffer, outputPtr, 64);
        return new TextDecoder().decode(hexBytes);
    } finally {
        dealloc(inputPtr, len);
        dealloc(outputPtr, 65);
    }
}

/**
 * Computes 64-bit difference hash (dHash) from image RGBA pixel data.
 */
export async function computeWasmDHash(
    rgba: Uint8ClampedArray | Uint8Array,
    width: number,
    height: number
): Promise<bigint> {
    const ok = await initStockWasm();
    if (!ok || !wasmExports) {
        return BigInt(0);
    }

    const { memory, alloc, dealloc, compute_dhash } = wasmExports;
    const byteLen = width * height * 4;
    const ptr = alloc(byteLen);

    try {
        new Uint8Array(memory.buffer, ptr, byteLen).set(rgba);
        return compute_dhash(ptr, width, height);
    } finally {
        dealloc(ptr, byteLen);
    }
}

/**
 * Compares two visual hashes using Hamming distance.
 * Returns difference in bits (0 to 64).
 * <= 5 indicates visual duplicate or minor crop/edit.
 */
export function compareWasmDHashes(hashA: bigint, hashB: bigint): number {
    if (wasmExports?.dhash_distance) {
        return wasmExports.dhash_distance(hashA, hashB);
    }
    // JS fallback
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

/**
 * Resamples RGBA pixel buffer using Rust's high-precision Lanczos3 2-pass convolution filter.
 */
export async function lanczos3Resample(
    srcRgba: Uint8ClampedArray | Uint8Array,
    srcW: number,
    srcH: number,
    dstW: number,
    dstH: number
): Promise<Uint8ClampedArray> {
    const ok = await initStockWasm();
    if (!ok || !wasmExports) {
        throw new Error("Rust WASM resampler unavailable");
    }

    const { memory, alloc, dealloc, lanczos3_resample_rgba } = wasmExports;
    const srcLen = srcW * srcH * 4;
    const dstLen = dstW * dstH * 4;

    const srcPtr = alloc(srcLen);
    const dstPtr = alloc(dstLen);

    try {
        new Uint8Array(memory.buffer, srcPtr, srcLen).set(srcRgba);
        lanczos3_resample_rgba(srcPtr, srcW, srcH, dstPtr, dstW, dstH);
        const resultSlice = new Uint8ClampedArray(dstLen);
        resultSlice.set(new Uint8Array(memory.buffer, dstPtr, dstLen));
        return resultSlice;
    } finally {
        dealloc(srcPtr, srcLen);
        dealloc(dstPtr, dstLen);
    }
}

/**
 * High-Level Client-Side Function:
 * Resamples an image Blob using Rust WASM Lanczos3 downscaling to maxDim (e.g. 1024px).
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
            return blob;
        }

        // Get source pixel data
        const canvas = document.createElement("canvas");
        canvas.width = srcW;
        canvas.height = srcH;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return blob;

        ctx.drawImage(bmp, 0, 0);
        bmp.close();

        const srcData = ctx.getImageData(0, 0, srcW, srcH);

        // Run through Rust WASM Lanczos3 convolution
        const resampledRgba = await lanczos3Resample(
            srcData.data,
            srcW,
            srcH,
            dstW,
            dstH
        );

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
        console.warn("[Rust WASM] Resample error, falling back to standard canvas:", err);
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
        const hash = await computeWasmDHash(imgData.data, sampleSize, sampleSize);
        return formatDHash(hash);
    } catch {
        return "";
    }
}
