import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    // API_URL bisa diganti bila port 3001 sedang dipakai
    proxy: { "/api": process.env.API_URL || "http://localhost:3001" },
  },
});
