import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { viteSingleFile } from "vite-plugin-singlefile";

// `npm run dev` serves the prototype; `npm run build` writes one self-contained dist/index.html.
export default defineConfig({
  root: "app",
  plugins: [react(), viteSingleFile()],
  build: { outDir: "../dist", emptyOutDir: true },
});
