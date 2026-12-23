import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
// @ts-expect-error type error without @types/node package
import process from "node:process";
const host = process.env.TAURI_DEV_HOST;
// HORSE_PORT lets a second copy run beside the app (Tauri itself always uses 1420).
const port = Number(process.env.HORSE_PORT) || 1420;

// https://vite.dev/config/
export default defineConfig(() => ({
  plugins: [react()],

  // Unit tests only; the browser tests in e2e/ run with Playwright (npm run test:e2e).
  test: { exclude: ["e2e/**", "node_modules/**"] },

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent Vite from obscuring rust errors
  clearScreen: false,
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    port,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      // 3. tell Vite to ignore watching `src-tauri`
      ignored: ["**/src-tauri/**"],
    },
  },
}));
