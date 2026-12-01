import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { proxy: { '/api/v1': { target: process.env.COLLAB_API_URL || 'http://127.0.0.1:8787', changeOrigin: true } } },
  build: { rollupOptions: { output: { manualChunks: { pdf: ['pdfjs-dist'] } } } },
})
