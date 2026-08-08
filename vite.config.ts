import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  // GitHub Pages：https://zuneway.github.io/work-schedule/
  base: process.env.GITHUB_PAGES === '1' ? '/work-schedule/' : '/',
  plugins: [react(), tailwindcss()],
})
