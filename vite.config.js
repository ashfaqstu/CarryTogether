import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Builds app/ into docs/app/. The family module is left out of the bundle on
// purpose: the page and docs/site-actions.js must import the same file, so the
// buttons and the agents work on one plan, not two copies.
export default defineConfig({
  root: "app",
  base: "./",
  plugins: [react()],
  build: {
    outDir: "../docs/app",
    emptyOutDir: true,
    target: "es2022",
    rollupOptions: {
      input: "app/src/main.jsx",
      external: ["#family"],
      output: {
        format: "es",
        paths: { "#family": "../core/family.js" },
        entryFileNames: "app.js",
        assetFileNames: (file) => (file.names?.[0] ?? file.name)?.endsWith(".css") ? "app.css" : "fonts/[name][extname]",
      },
    },
  },
});
