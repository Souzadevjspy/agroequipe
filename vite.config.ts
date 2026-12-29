import tailwind from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { readdirSync } from 'node:fs'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// Telas de abertura do iOS: uma <link> por tamanho de aparelho gerado em public/splash.
const splash = () => ({
  name: 'ios-splash',
  transformIndexHtml: () =>
    readdirSync('public/splash').filter((f) => f.endsWith('.png')).map((f) => {
      const [w, h, r] = f.replace('.png', '').split(/[x@]/).map(Number)
      return {
        tag: 'link', injectTo: 'head' as const,
        attrs: {
          rel: 'apple-touch-startup-image', href: `./splash/${f}`,
          media: `(device-width: ${w / r}px) and (device-height: ${h / r}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: portrait)`,
        },
      }
    }),
})

export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwind(),
    splash(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icons/*.png', 'brand/*.png'],
      workbox: { globPatterns: ['**/*.{js,css,html,png,svg,webmanifest}', 'assets/*.woff2'], globIgnores: ['splash/**'], maximumFileSizeToCacheInBytes: 4_000_000, navigateFallback: 'index.html' },
      manifest: {
        name: 'AgroEquipe', short_name: 'AgroEquipe', description: 'Controle de folgas e presença da equipe rural — GroupAgros',
        lang: 'pt-BR', start_url: './', scope: './', display: 'standalone', orientation: 'portrait',
        theme_color: '#083d2b', background_color: '#fef8f1',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
