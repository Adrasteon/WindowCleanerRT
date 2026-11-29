import { build } from "esbuild";
import fs from "node:fs";
import path from "node:path";

const outDir = path.resolve(process.cwd(), "dist-electron");
fs.mkdirSync(outDir, { recursive: true });

await Promise.all([
  build({
    entryPoints: [path.resolve(process.cwd(), "electron/main.ts")],
    bundle: true,
    platform: "node",
    target: "node20",
    format: "cjs",
    outfile: path.join(outDir, "main.cjs"),
    external: ["electron", "vite", "@vitejs/plugin-react", "@tailwindcss/vite"],
    define: { "import.meta.url": "undefined" },
    sourcemap: false,
    logLevel: "info",
  }),
  build({
    entryPoints: [path.resolve(process.cwd(), "electron/preload.ts")],
    bundle: true,
    platform: "node",
    target: "node20",
    format: "cjs",
    outfile: path.join(outDir, "preload.cjs"),
    external: ["electron"],
    sourcemap: false,
    logLevel: "info",
  }),
]);

console.log("Compiled Electron main and preload bundles into dist-electron/");
