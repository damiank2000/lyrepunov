import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The build's identity, shown in Diagnostics so it is clear which version a browser is running
const sha = (process.env.GITHUB_SHA ?? "").slice(0, 7) || "dev";

export default defineConfig({
  // GitHub Pages serves the site from /lyrepunov/
  base: "/lyrepunov/",
  define: { __BUILD__: JSON.stringify({ sha, built: new Date().toISOString() }) },
  plugins: [react()],
});
