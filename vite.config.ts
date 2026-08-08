import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

const isPages = process.env.GITHUB_PAGES === '1'
const isElectron = process.env.ELECTRON === '1'
const base = isPages ? '/work-schedule/' : isElectron ? './' : '/'

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    // 桌面安裝包走本機 HTTP，不需要 PWA service worker
    !isElectron &&
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'mascot-calendar.png',
          'hero-schedule.png',
          'icons/icon-192.png',
          'icons/icon-512.png',
        ],
        manifest: {
          name: '班表小幫手',
          short_name: '班表小幫手',
          description: '方便排班：休假、自動 A/P、匯入匯出與時數偵測',
          theme_color: '#3fad8c',
          background_color: '#eef8f4',
          display: 'standalone',
          orientation: 'any',
          lang: 'zh-Hant',
          start_url: '.',
          scope: '.',
          icons: [
            {
              src: 'icons/icon-192.png',
              sizes: '192x192',
              type: 'image/png',
            },
            {
              src: 'icons/icon-512.png',
              sizes: '512x512',
              type: 'image/png',
            },
            {
              src: 'icons/icon-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
          categories: ['productivity', 'business'],
        },
        workbox: {
          // 只預快取 App 本體；tesseract 改 runtime 快取
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2,webmanifest}'],
          globIgnores: ['**/tesseract/**'],
          maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
          navigateFallback: 'index.html',
          runtimeCaching: [
            {
              urlPattern: ({ url }) => url.pathname.includes('/tesseract/'),
              handler: 'CacheFirst',
              options: {
                cacheName: 'tesseract-assets',
                expiration: {
                  maxEntries: 40,
                  maxAgeSeconds: 60 * 60 * 24 * 90,
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
  ].filter(Boolean),
})
