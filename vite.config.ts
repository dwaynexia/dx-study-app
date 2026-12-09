import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: '/study/',
  server: {
    host: '127.0.0.1', port: 5175, strictPort: true,
    proxy: { '/study-api': {
      target: 'http://127.0.0.1:8085',
      rewrite: path => path.replace(/^\/study-api/, '/api'),
    } },
  },
})
