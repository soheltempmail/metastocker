/**
 * Copies the prebuilt Ghostscript WASM artifacts into `public/ghostscript` so the
 * browser can load them at runtime (/ghostscript/gs.js + /ghostscript/gs.wasm).
 *
 * They are served as plain static assets instead of being bundled, because gs.js
 * resolves its .wasm sibling via import.meta.url and contains Node-only branches
 * that a bundler would otherwise choke on. The 15 MB wasm is intentionally not
 * committed; this script runs on install and before every build.
 */
import { mkdir, copyFile, stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const sourceDir = join(projectRoot, "node_modules", "@okathira", "ghostpdl-wasm", "dist");
const destDir = join(projectRoot, "public", "ghostscript");
const artifacts = ["gs.js", "gs.wasm"];

async function copyIfChanged(name) {
    const source = join(sourceDir, name);
    const dest = join(destDir, name);

    if (!existsSync(source)) {
        throw new Error(`Ghostscript artifact missing: ${source}. Run "npm install" first.`);
    }

    const sourceSize = (await stat(source)).size;
    const destSize = await stat(dest).then((s) => s.size).catch(() => -1);
    if (sourceSize === destSize) return false;

    await copyFile(source, dest);
    return true;
}

await mkdir(destDir, { recursive: true });

const copied = [];
for (const name of artifacts) {
    if (await copyIfChanged(name)) copied.push(name);
}

console.log(
    copied.length > 0
        ? `[ghostscript] copied to public/ghostscript: ${copied.join(", ")}`
        : "[ghostscript] browser assets already up to date"
);
