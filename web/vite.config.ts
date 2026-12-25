import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: { license: { fileName: "licenses/web.md" } },
  server: { proxy: { "/ws": { target: "http://localhost:8080", ws: true } } },
})
