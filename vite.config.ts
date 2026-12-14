import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // changeOrigin: false conserva l'indirizzo originale, che il server confronta con Origin.
      '/api': { target: 'http://127.0.0.1:3001', changeOrigin: false },
    },
  },
})
