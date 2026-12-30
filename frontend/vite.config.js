import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  build: { manifest: true }, // lo usa scripts/prerender.mjs
  plugins: [
    vue(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'icon-192.png', 'icon-512.png'],
      // El manifest es un archivo propio (public/manifest.webmanifest) y no se precachea: en el subdominio
      // de cada institución lo reemplaza el Worker con su nombre e ícono.
      manifest: false,
      workbox: {
        // El HTML lo arma el Worker (idioma, título y datos de cada página): siempre se pide a la red y solo
        // sin conexión se usa la última copia. La API nunca se cachea: los montos tienen que ser actuales.
        globPatterns: ['**/*.{js,css,woff2}'],
        navigateFallback: null,
        runtimeCaching: [{ urlPattern: ({ request, url }) => request.mode === 'navigate' && !url.pathname.startsWith('/api/'), handler: 'NetworkFirst', options: { cacheName: 'paginas', expiration: { maxEntries: 20 } } }],
      },
    }),
  ],
  // Permite probar subdominios en local (ej. demo.charitybox.test apuntando a 127.0.0.1)
  // y manda /api al Worker local (npx wrangler dev, puerto 8787).
  server: {
    port: 5173,
    allowedHosts: ['.' + (process.env.VITE_BASE_DOMAIN || 'charitybox.app')],
    proxy: { '/api': { target: 'http://localhost:8787', changeOrigin: false } },
  },
})
