// vite.config.mjs
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// viteStaticCopy 관련 import와 plugins 내용을 모두 제거합니다.

export default defineConfig({
  plugins: [
    react() // react() 플러그인만 남깁니다.
  ],
  server: {
    port: 5175,
    strictPort: true,
    open: false,
  },
  preview: {
    port: 5175,
    strictPort: true,
  },
})