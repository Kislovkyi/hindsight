import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  // relative paths, so the build works from any folder, including GitHub Pages
  base: "./",
  plugins: [react()],
});
