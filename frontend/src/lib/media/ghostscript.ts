/**
 * Browser-side EPS/AI/PDF rasterization with WebAssembly Ghostscript.
 *
 * The prebuilt Ghostscript WASM (`gs.js` + `gs.wasm`) is served as a static
 * asset from `/ghostscript` (placed there by `scripts/copy-ghostscript.mjs`).
 * `gs.js` is loaded at runtime rather than bundled, because it resolves its
 * `.wasm` sibling through `import.meta.url` and carries Node-only branches that
 * a bundler would mangle.
 *
 * Everything runs inside the user's browser. The uploaded file never leaves the
 * device — no server, no cloud storage.
 */

interface GhostscriptFS {
    writeFile(path: string, data: Uint8Array): void;
    readFile(path: string): Uint8Array;
    unlink(path: string): void;
}

interface GhostscriptModule {
    FS: GhostscriptFS;
    callMain(args: string[]): void;
}

type GhostscriptFactory = (config?: Record<string, unknown>) => Promise<GhostscriptModule>;

const GS_JS_PATH = "/ghostscript/gs.js";
const GS_WASM_PATH = "/ghostscript/gs.wasm";

let modulePromise: Promise<GhostscriptModule> | null = null;

/**
 * True when the Ghostscript WASM module has already been instantiated in this
 * browser session. Uploads use this to avoid re-loading the ~15 MB payload for
 * every vector file.
 */
export function isGhostscriptLoaded(): boolean {
    return modulePromise !== null;
}

/**
 * Loads (and caches) the Ghostscript WASM module on demand. This is triggered
 * only when the user uploads a vector (EPS/AI) file, never on app start, so
 * users who only work with raster files never pay the download/instantiate cost.
 */
export async function loadGhostscript(): Promise<boolean> {
    if (typeof window === "undefined" || typeof WebAssembly === "undefined") {
        return false;
    }
    try {
        await getModule();
        return true;
    } catch {
        return false;
    }
}

// A single Emscripten instance shares one virtual filesystem and interpreter
// state, so conversions must run one at a time. This chain serializes them.
let queue: Promise<unknown> = Promise.resolve();

async function instantiate(): Promise<GhostscriptModule> {
    // Runtime import — the ignore hints keep the bundler from trying to resolve
    // (and re-bundle) the static asset.
    const loaded = (await import(
        /* turbopackIgnore: true */ /* webpackIgnore: true */ GS_JS_PATH
    )) as { default?: GhostscriptFactory } | GhostscriptFactory;

    const factory = (typeof loaded === "function" ? loaded : loaded.default) as GhostscriptFactory;
    if (typeof factory !== "function") {
        throw new Error("Ghostscript WASM loader did not export a factory");
    }

    return factory({
        // gs.wasm sits next to gs.js in /ghostscript; silence Ghostscript chatter.
        locateFile: (path: string) => (path.endsWith(".wasm") ? GS_WASM_PATH : path),
        print: () => {},
        printErr: () => {},
    });
}

function getModule(): Promise<GhostscriptModule> {
    if (!modulePromise) {
        modulePromise = instantiate().catch((error) => {
            modulePromise = null;
            throw error;
        });
    }
    return modulePromise;
}

function enqueue<T>(task: (mod: GhostscriptModule) => T): Promise<T> {
    const run = queue.then(async () => task(await getModule()));
    queue = run.then(
        () => undefined,
        () => undefined,
    );
    return run;
}

/**
 * Rasterizes an EPS/AI/PDF buffer to a JPEG Blob entirely in the browser.
 * Returns null when Ghostscript is unavailable or cannot render the input.
 */
export function convertWithBrowserGhostscript(data: ArrayBuffer): Promise<Blob | null> {
    if (typeof window === "undefined" || typeof WebAssembly === "undefined") {
        return Promise.resolve(null);
    }

    return enqueue((mod) => {
        const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const inputName = `in_${id}.eps`;
        const outputName = `out_${id}.jpg`;

        try {
            mod.FS.writeFile(inputName, new Uint8Array(data));

            try {
                mod.callMain([
                    "-q",
                    "-dSAFER",
                    "-dBATCH",
                    "-dNOPAUSE",
                    "-dEPSCrop",
                    "-sDEVICE=jpeg",
                    "-r150",
                    "-dJPEGQ=85",
                    `-sOutputFile=${outputName}`,
                    inputName,
                ]);
            } catch {
                // Emscripten throws when Ghostscript calls exit(); the output
                // file (if any) is still on the virtual filesystem.
            }

            let output: Uint8Array;
            try {
                output = mod.FS.readFile(outputName);
            } catch {
                return null;
            }

            if (!output || output.length === 0) return null;
            // Copy out of the module's memory before wrapping it in a Blob.
            return new Blob([new Uint8Array(output)], { type: "image/jpeg" });
        } finally {
            try {
                mod.FS.unlink(inputName);
            } catch {
                // ignore cleanup errors
            }
            try {
                mod.FS.unlink(outputName);
            } catch {
                // ignore cleanup errors
            }
        }
    });
}
