import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icon.svg"],
      manifest: {
        name: "Pawfolio AI",
        short_name: "Pawfolio",
        start_url: "/app/today",
        display: "standalone",
        background_color: "#F7F4EA",
        theme_color: "#F7F4EA",
        icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
      },
      workbox: { navigateFallback: "/index.html" },
    }),
  ],
  // Timeline lazy-loads recharts (~500 kB); everything else stays small.
  build: { chunkSizeWarningLimit: 600 },
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
});
