import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA, type ManifestOptions } from 'vite-plugin-pwa'
import { MANIFEST_FILES, manifestColors, type ManifestTheme } from './src/lib/themeManifest'

const ONE_YEAR_IN_SECONDS = 60 * 60 * 24 * 365
const SEVEN_DAYS_IN_SECONDS = 60 * 60 * 24 * 7

const { dark: DEFAULT_MANIFEST_FILE, ...OTHER_MANIFEST_FILES } = MANIFEST_FILES

const APP_MANIFEST: Partial<ManifestOptions> = {
  id: '/',
  name: 'Mealories',
  short_name: 'Mealories',
  description: 'Aplikacja do planowania posiłków.',
  lang: 'pl',
  start_url: '/',
  scope: '/',
  display: 'standalone',
  orientation: 'portrait',
  share_target: {
    action: '/share-recipe',
    method: 'POST',
    enctype: 'multipart/form-data',
    params: {
      title: 'title',
      text: 'text',
      url: 'url',
      files: [{ name: 'files', accept: ['image/*', 'application/pdf', '.pdf'] }]
    }
  },
  icons: [
    {
      src: 'pwa-64x64.png',
      sizes: '64x64',
      type: 'image/png'
    },
    {
      src: 'pwa-192x192.png',
      sizes: '192x192',
      type: 'image/png'
    },
    {
      src: 'pwa-512x512.png',
      sizes: '512x512',
      type: 'image/png'
    },
    {
      src: 'maskable-icon-512x512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'maskable'
    }
  ]
}

function themeManifests(): Plugin {
  return {
    name: 'theme-manifests',
    apply: 'build',
    generateBundle() {
      for (const preference of Object.keys(OTHER_MANIFEST_FILES) as ManifestTheme[]) {
        this.emitFile({
          type: 'asset',
          fileName: MANIFEST_FILES[preference],
          source: JSON.stringify({ ...APP_MANIFEST, ...manifestColors(preference) }),
        })
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  envDir: '..',
  plugins: [
    react(),
    tailwindcss(),
    themeManifests(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'favicon.svg', 'apple-touch-icon-180x180.png', 'recipe-images/default-light.svg', 'recipe-images/default-dark.svg'],
      manifestFilename: DEFAULT_MANIFEST_FILE,
      manifest: { ...APP_MANIFEST, ...manifestColors('dark') },
      workbox: {
        importScripts: ['share-target.js', 'push-notifications.js'],
        navigateFallback: '/index.html',
        runtimeCaching: [
          {
            urlPattern: ({ request, sameOrigin }) => request.destination === 'font' && sameOrigin,
            handler: 'CacheFirst',
            options: {
              cacheName: 'fonts',
              cacheableResponse: { statuses: [200] },
              expiration: { maxEntries: 30, maxAgeSeconds: ONE_YEAR_IN_SECONDS }
            }
          },
          {
            urlPattern: ({ request, sameOrigin }) => request.destination === 'image' && !sameOrigin,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'recipe-images',
              cacheableResponse: { statuses: [0, 200] },
              expiration: { maxEntries: 30, maxAgeSeconds: SEVEN_DAYS_IN_SECONDS, purgeOnQuotaError: true }
            }
          }
        ]
      }
    })
  ],
})
