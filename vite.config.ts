import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base "./" → funziona su qualsiasi sottocartella di GitHub Pages (qualunque nome abbia il repo)
export default defineConfig({
  base: "./",
  plugins: [react()],
  build: {
    outDir: "dist",
    sourcemap: false,
    chunkSizeWarningLimit: 900,
  },
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
  },
});
