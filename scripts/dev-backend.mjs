import { spawn, execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

function parseEnvFile(filePath) {
  if (!existsSync(filePath)) return {};
  const entries = {};
  const content = readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    entries[key] = value;
  }
  return entries;
}

function commandExists(cmd) {
  try {
    const checker = process.platform === "win32" ? "where.exe" : "which";
    execFileSync(checker, [cmd], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

function getWindowsToolchainOverride() {
  if (process.platform !== "win32") return null;
  if (commandExists("link.exe")) return null;
  try {
    const toolchains = execFileSync("rustup", ["toolchain", "list"], {
      encoding: "utf8",
    });
    if (toolchains.includes("stable-x86_64-pc-windows-gnu")) {
      return "+stable-x86_64-pc-windows-gnu";
    }
  } catch {
    // Ignore if rustup is unavailable; fall back to default cargo.
  }
  return null;
}

const fileEnv = {
  ...parseEnvFile(join(projectRoot, ".env")),
  ...parseEnvFile(join(projectRoot, ".env.local")),
};

const env = {
  ...fileEnv,
  ...process.env,
};

env.PORT = env.BACKEND_PORT || (env.PORT && env.PORT !== "3000" ? env.PORT : "8080");

const cargoArgs = [];
const toolchainOverride = getWindowsToolchainOverride();
if (toolchainOverride) {
  cargoArgs.push(toolchainOverride);
}
cargoArgs.push("run", "--manifest-path", "api/Cargo.toml", "--bin", "main");

const child = spawn("cargo", cargoArgs, {
  cwd: projectRoot,
  env,
  stdio: "inherit",
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    if (!child.killed) {
      child.kill(signal);
    }
  });
}

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 0);
});
