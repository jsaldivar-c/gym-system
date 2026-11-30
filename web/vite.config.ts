/// <reference types="vitest/config" />
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Los tests formatean horas: se fija la zona del gimnasio para que den igual en cualquier máquina (y en la CI, que está en UTC).
process.env.TZ = "America/Mexico_City";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true }, // la API solo acepta este origen (CORS)
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup.ts"],
    css: { modules: { classNameStrategy: "non-scoped" } },
  },
});
