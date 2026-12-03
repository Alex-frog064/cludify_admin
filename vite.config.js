import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const apiOrigin = "https://qualify-mo00.onrender.com";

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api": {
        target: apiOrigin,
        changeOrigin: true,
        secure: true,
      },
      "/socket.io": {
        target: apiOrigin,
        changeOrigin: true,
        secure: true,
        ws: true,
      },
    },
  },
});
