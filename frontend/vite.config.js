import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    vue(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'CharityBox',
        short_name: 'CharityBox',
        description: 'Alcancía digital para instituciones, conectada a MercadoPago',
        lang: 'es-AR',
        theme_color: '#0f766e',
        background_color: '#fafaf9',
        display: 'standalone',
        start_url: '/',
        icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }],
      },
      workbox: {
        // La API nunca se cachea: los montos y estados tienen que ser siempre actuales.
        navigateFallbackDenylist: [/^\/api\//],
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
