import { spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const frontendDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const standaloneDir = resolve(frontendDir, ".next/standalone");
const workspaceStandaloneAppDir = existsSync(
  resolve(standaloneDir, "apps/frontend/server.js"),
)
  ? resolve(standaloneDir, "apps/frontend")
  : resolve(standaloneDir, "frontend");
const appRoot = existsSync(resolve(workspaceStandaloneAppDir, "server.js"))
  ? workspaceStandaloneAppDir
  : standaloneDir;
const standaloneServer = resolve(appRoot, "server.js");

if (!existsSync(standaloneServer)) {
  console.error(
    "Missing .next/standalone server.js. Run 'npm run build' first.",
  );
  process.exit(1);
}

const staticSrc = resolve(frontendDir, ".next/static");
const staticDst = resolve(appRoot, ".next/static");
if (existsSync(staticSrc)) {
  mkdirSync(dirname(staticDst), { recursive: true });
  cpSync(staticSrc, staticDst, { recursive: true, force: true });
}

const publicSrc = resolve(frontendDir, "public");
const publicDst = resolve(appRoot, "public");
if (existsSync(publicSrc)) {
  cpSync(publicSrc, publicDst, { recursive: true, force: true });
}

const port = String(process.env.E2E_PORT || process.env.PORT || 3000);
const child = spawn(process.execPath, [standaloneServer], {
  cwd: appRoot,
  env: {
    ...process.env,
    HOSTNAME: "127.0.0.1",
    PORT: port,
  },
  stdio: "inherit",
});

for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => child.kill(signal));
}
child.on("exit", (code) => process.exit(code ?? 0));
