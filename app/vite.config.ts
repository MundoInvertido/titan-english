import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import {VitePWA} from 'vite-plugin-pwa';

// Caminho base do site: '/' no Firebase Hosting e local; '/<repositório>/' no GitHub Pages (definido no workflow).
const base = process.env.VITE_BASE || '/';

export default defineConfig({
  base,
  server: {port: Number(process.env.PORT) || 5173, strictPort: true},
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Titan English', short_name: 'Titan English', lang: 'pt-BR',
        display: 'standalone', start_url: base, scope: base, background_color: '#FFFFFF', theme_color: '#FFFFFF',
        icons: [{src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable'}]
      },
      workbox: {globPatterns: ['**/*.{js,css,html,svg,woff2}'], navigateFallback: `${base}index.html`}
    })
  ]
});
