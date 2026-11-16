import { resolve } from 'node:path'

import react from '@vitejs/plugin-react'
import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Les ports viennent du .env de la racine du dépôt, partagé avec l'API et Docker Compose.
  const env: Record<string, string> = loadEnv(mode, resolve(import.meta.dirname, '../..'), '')
  const webPort: number = Number(env['WEB_PORT'] ?? 5180)
  const apiPort: number = Number(env['API_PORT'] ?? 3100)

  return {
    plugins: [react()],
    resolve: {
      alias: {
        '@tests': resolve(import.meta.dirname, 'tests'),
        '@': resolve(import.meta.dirname, 'src'),
      },
    },
    build: {
      // Les polices doivent rester des fichiers servis par l'origine : la CSP interdit font-src data:.
      assetsInlineLimit: 0,
      rolldownOptions: {
        output: {
          // React et le reste des dépendances en deux fichiers : un seul dépasserait le seuil d'alerte de taille.
          codeSplitting: {
            groups: [
              { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
              { name: 'vendor', test: /node_modules/ },
            ],
          },
        },
      },
    },
    server: {
      port: webPort,
      strictPort: true,
      proxy: {
        '/api': `http://localhost:${apiPort}`,
      },
    },
    preview: {
      port: webPort,
      strictPort: true,
    },
    test: {
      environment: 'jsdom',
      setupFiles: ['./tests/setup.ts'],
      include: ['tests/**/*.test.{ts,tsx}'],
    },
  }
})
