import { fileURLToPath, URL } from 'node:url';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_FIREBASE_');
  const isFirebaseConfigured = Boolean(
    env.VITE_FIREBASE_API_KEY?.trim() &&
      env.VITE_FIREBASE_AUTH_DOMAIN?.trim() &&
      env.VITE_FIREBASE_PROJECT_ID?.trim() &&
      env.VITE_FIREBASE_APP_ID?.trim(),
  );

  return {
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'prompt',
        includeManifestIcons: false,
        manifest: {
          id: '/',
          scope: '/',
          name: 'Fish&Split',
          short_name: 'Fish&Split',
          description: 'Учёт и справедливое распределение трат на рыбацких вылазках',
          lang: 'ru',
          theme_color: '#0f766e',
          background_color: '#090a0d',
          display: 'standalone',
          orientation: 'portrait-primary',
          categories: ['finance', 'utilities'],
          start_url: '/',
          icons: [
            {
              src: 'pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: 'pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: 'pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          clientsClaim: true,
          cleanupOutdatedCaches: true,
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/__/, /\/[^/?]+\.[^/]+$/],
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
          globIgnores: isFirebaseConfigured
            ? ['**/node_modules/**/*', 'sw.js', 'workbox-*.js']
            : ['**/node_modules/**/*', 'sw.js', 'workbox-*.js', '**/firebase-*.js'],
        },
      }),
    ],
    build: {
      // @firebase/firestore ships a single monolithic ESM bundle (~619 kB minified, lazy-loaded only when configured)
      chunkSizeWarningLimit: 650,
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'react-vendor',
                test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
                priority: 40,
              },
              {
                name: 'tslib',
                test: /node_modules[\\/]tslib[\\/]/,
                priority: 35,
              },
              {
                name: 'firebase-firestore',
                test: /node_modules[\\/](@firebase[\\/]firestore|firebase[\\/]firestore)/,
                priority: 30,
              },
              {
                name: 'firebase-auth',
                test: /node_modules[\\/](@firebase[\\/]auth|firebase[\\/]auth)/,
                priority: 25,
              },
              {
                name: 'firebase-core',
                test: /node_modules[\\/](@firebase|firebase)[\\/]/,
                priority: 20,
              },
              {
                name: 'ui-vendor',
                test: /node_modules[\\/](@radix-ui|radix-ui|vaul|lucide-react|motion|framer-motion)[\\/]/,
                priority: 15,
              },
            ],
          },
        },
      },
    },
    test: {
      environment: 'jsdom',
      setupFiles: './src/test/setup.ts',
      globals: true,
    },
  };
});
