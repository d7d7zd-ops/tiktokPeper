import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// 打成单个 HTML：双击 dist/index.html 就能跑，不需要服务器。
export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
  build: { target: 'es2022', assetsInlineLimit: 1e8, chunkSizeWarningLimit: 4000 },
})
