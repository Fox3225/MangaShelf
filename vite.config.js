import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
import { cpSync } from "node:fs";
export default defineConfig({
  plugins: [
    tailwindcss(),
    {
      name: "recursos-pdf",
      closeBundle() {
        for (const d of ["cmaps", "iccs", "standard_fonts", "wasm"])
          cpSync("node_modules/pdfjs-dist/" + d, "dist/" + d, {
            recursive: true,
          });
      },
    },
  ],
  build: { target: "esnext" },
  server: { strictPort: true, watch: { ignored: ["**/src-tauri/**"] } },
});
