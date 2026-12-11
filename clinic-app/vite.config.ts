import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Served by the Next.js site: assets live under /clinic-app/, pages under /clinic/ (see next.config.ts).
export default defineConfig({
  base: "/clinic-app/",
  plugins: [
    react(),
    tailwindcss(),
  ],
  // Charts and the landing page are lazy chunks; the main chunk carries React, the router and Supabase.
  build: { chunkSizeWarningLimit: 700 },
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
});
