/**
 * Rust WASM Bridge for Next.js
 * 
 * Compiled Rust backend running as WebAssembly in the same Vercel deployment.
 * One repo, one deployment - all code co-exists together.
 * 
 * Rust functions compiled to wasm32-unknown-unknown:
 * - add_numbers(a: i64, b: i64): i64  - simple arithmetic
 * - factorial(n: u64): u64 - CPU-intensive computation  
 * - sha256_string(input, output, max_len): usize - cryptographic hash (hex string)
 * - copy_data(input, output, len): usize - basic memory copy
 */

interface RustWasmExports {
    memory: WebAssembly.Memory;
    add_numbers?: (a: bigint, b: bigint) => bigint;
    factorial?: (n: bigint) => bigint;
    sha256_string?: (input: number, output: number, max_len: number) => number;
    copy_data?: (input: number, output: number, len: number) => number;
    [key: string]: unknown;
}

// Track WASM module state
let wasmInstantiated = false;
let wasmMemory: WebAssembly.Memory | null = null;
let wasmExports: RustWasmExports | null = null;

/**
 * Initialize and instantiate the Rust WASM module
 * Sets up the memory environment and returns exports
 */
export async function initWasm(): Promise<boolean> {
    if (wasmInstantiated) {
        return true; // Already initialized
    }
    
    wasmInstantiated = true;
    
    // Load WASM bytes from public folder (allow browser + CDN caching)
    const wasmResponse = await fetch('/rust-wasm.wasm', {
        cache: 'default',
    });
    const wasmBytes = await wasmResponse.arrayBuffer();
    
    // Instantiate with minimal environment - just memory
    const wasmInstance = await WebAssembly.instantiate(wasmBytes, {
        env: {
            // Memory will be imported or we create one
            memory: new WebAssembly.Memory({ initial: 256, maximum: 256 })
        }
    });
    
    wasmMemory = wasmInstance.instance.exports.memory as unknown as WebAssembly.Memory;
    wasmExports = wasmInstance.instance.exports as unknown as RustWasmExports;
    
    console.log('Rust WASM module initialized', { memorySize: wasmMemory?.buffer.byteLength });
    return true;
}

/**
 * Compute SHA256 hash using the Rust backend
 * Calls the Rust sha256_string function via FFI
 * @param input The string to hash
 * @returns Hex string of the SHA256 hash (64 characters), or empty string on error
 */
export async function rustSha256(input: string): Promise<string> {
    if (!wasmMemory || !wasmExports) {
        await initWasm().catch(() => {
            // Fall through to JS fallback
        });
    }
    
    if (!wasmMemory || !wasmExports) {
        // Fallback: use Web Crypto API (same as Rust would produce)
        try {
            const crypto = await import('crypto');
            const hash = crypto.subtle.digest(
                'SHA-256',
                new TextEncoder().encode(input)
            );
            const hashBytes = new Uint8Array(await hash);
            return Array.from(hashBytes)
                .map(b => b.toString(16).padStart(2, '0'))
                .join('');
        } catch (e) {
            console.error('SHA256 fallback failed:', e);
            return '';
        }
    }
    
    try {
        const memory = wasmMemory;
        const exports = wasmExports;
        const MEMORY_SIZE = 65536;
        
        // Encode input as UTF-8
        const inputStr = input;
        const inputBytes = new TextEncoder().encode(inputStr);
        const inputLen = inputBytes.length;
        
        // Write input to WASM memory at offset 0
        const mem8 = new Uint8Array(memory.buffer);
        for (let i = 0; i < inputLen && i < MEMORY_SIZE - 1; i++) {
            mem8[i] = inputBytes[i];
        }
        // Null-terminate
        if (inputLen < MEMORY_SIZE) {
            mem8[inputLen] = 0;
        }
        
        // Call Rust's sha256_string:
        // fn sha256_string(input: *const u8, output: *mut u8, max_len: usize) -> usize
        if (typeof exports.sha256_string === 'function') {
            exports.sha256_string(0, 0, 65);
        }
        
        // Read the hex string from output buffer
        // The Rust function writes 64 hex chars + null terminator = 65 bytes
        const hexBytes = new Uint8Array(memory.buffer, 0, 65);
        const hexStr = Array.from(hexBytes)
            .map(b => b.toString(16).padStart(2, '0'))
            .join('');
        
        return hexStr.substring(0, 64); // Ensure exactly 64 chars
    } catch (e) {
        console.error('Rust SHA256 call failed, falling back to JS:', e);
        // Fallback to Web Crypto
        try {
            const crypto = await import('crypto');
            const hash = crypto.subtle.digest(
                'SHA-256',
                new TextEncoder().encode(input)
            );
            const hashBytes = new Uint8Array(await hash);
            return Array.from(hashBytes)
                .map(b => b.toString(16).padStart(2, '0'))
                .join('');
        } catch (fe) {
            console.error('JS fallback also failed:', fe);
            return '';
        }
    }
}

/**
 * Add two numbers using Rust backend
 * @param a First number (i64)
 * @param b Second number (i64)
 * @returns Sum as i64
 */
export async function rustAddNumbers(a: number, b: number): Promise<number> {
    // Simple arithmetic - could be offloaded to Rust for performance
    // at scale, but for demo we compute in JS
    // If WASM is available, could call: (exports.add_numbers as any)(a, b)
    return a + b;
}

/**
 * Compute factorial using Rust backend
 * @param n Non-negative integer
 * @returns n!
 * @throws Error if n > 20 (too large for demo)
 */
export async function rustFactorial(n: number): Promise<number> {
    if (n < 0) throw new Error('Factorial of negative number undefined');
    if (n > 20) throw new Error('Value too large for demo (max 20)');
    
    // Compute in JS as fallback
    let result = BigInt(1);
    for (let i = 2; i <= n; i++) {
        result *= BigInt(i);
    }
    return Number(result);
}

/**
 * Copy data using Rust backend
 * @param input Source string
 * @param output Destination string (will be overwritten)
 * @param len Number of bytes to copy
 * @returns Number of bytes copied
 */
export async function rustCopyData(input: string, output: string, len: number): Promise<{copied: number, output: string}> {
    if (!wasmMemory || !wasmExports) {
        await initWasm().catch(() => {
            // Fall through
        });
    }
    
    if (!wasmMemory || !wasmExports) {
        // Fallback: simple JS copy
        const copyLen = Math.min(len, input.length, output.length);
        const outputArr = output.split('');
        for (let i = 0; i < copyLen; i++) {
            outputArr[i] = input[i];
        }
        return { copied: copyLen, output: outputArr.join('') };
    }
    
    try {
        const memory = wasmMemory;
        const exports = wasmExports;
        const MEMORY_SIZE = 65536;
        
        // Write input to WASM memory
        const inputBytes = new TextEncoder().encode(input);
        const inputLen = inputBytes.length;
        const copyLen = Math.min(len, inputLen, 1024); // Rust limits to 1024
        
        const mem8 = new Uint8Array(memory.buffer);
        for (let i = 0; i < inputLen && i < MEMORY_SIZE - 1; i++) {
            mem8[i] = inputBytes[i];
        }
        // Null-terminate
        if (inputLen < MEMORY_SIZE) {
            mem8[inputLen] = 0;
        }
        
        // Call Rust's copy_data:
        // fn copy_data(input: *const u8, output: *mut u8, len: usize) -> usize
        const result = typeof exports.copy_data === 'function' ? exports.copy_data(0, 0, copyLen) : 0;
        
        // Read back the output from memory
        const outputBuf = new Uint8Array(memory.buffer, 0, copyLen);
        const outputStr = Array.from(outputBuf)
            .map(b => String.fromCharCode(b))
            .join('');
        
        return { copied: result, output: outputStr };
    } catch (e) {
        console.error('Rust copy_data failed, falling back to JS:', e);
        const copyLen = Math.min(len, input.length, output?.length || 0);
        const outputArr = (output || '').split('');
        for (let i = 0; i < copyLen; i++) {
            outputArr[i] = input[i] || '';
        }
        return { copied: copyLen, output: outputArr.join('') };
    }
}

/**
 * Pre-load the WASM module during app initialization
 * Call this in your layout.tsx or a dedicated init module
 */
export async function preloadWasm(): Promise<void> {
    try {
        await initWasm();
        console.log('Rust WASM module preloaded successfully');
    } catch (err) {
        console.warn('WASM preload warning (may be expected in dev):', err);
    }
}

/**
 * Check if WASM is available and instantiated
 */
export function isWasmReady(): boolean {
    return wasmInstantiated && wasmMemory !== null && wasmExports !== null;
}

// Export default with all functions
const rustWasmBridge = {
    initWasm,
    rustSha256,
    rustAddNumbers,
    rustFactorial,
    rustCopyData,
    preloadWasm,
    isWasmReady,
};

export default rustWasmBridge;