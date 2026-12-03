import fs from "node:fs";
import path from "node:path";
import { parseEnv } from "node:util";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(() => {
  // Read PORT from server/.env so each member's dev proxy points at their own server.
  // Only PORT is used here; nothing from server/.env reaches the browser.
  // (Vite's loadEnv isn't used because it lets the shell's own PORT override the file.)
  const serverEnvFile = path.resolve(import.meta.dirname, "../server/.env");
  const serverEnv = fs.existsSync(serverEnvFile) ? parseEnv(fs.readFileSync(serverEnvFile, "utf8")) : {};
  const apiPort = serverEnv.PORT || "5000";

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: { "@": path.resolve(import.meta.dirname, "src") },
    },
    server: {
      port: 5173,
      // In development the client calls /api/... and Vite forwards it to Express,
      // so the browser sees one origin and needs no CORS.
      proxy: {
        "/api": { target: `http://127.0.0.1:${apiPort}`, changeOrigin: true },
      },
    },
  };
});
