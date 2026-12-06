import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// GitHub Pages serves the site from /lyrepunov/
export default defineConfig({
  base: "/lyrepunov/",
  plugins: [react()],
});
