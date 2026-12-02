import { resolve } from 'node:path'

import react from '@vitejs/plugin-react'
import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Les ports viennent du .env de la racine du dépôt, partagé avec l'API et Docker Compose.
  const userNodeEnv: string | undefined = process.env['VITE_USER_NODE_ENV']
  const env: Record<string, string> = loadEnv(mode, resolve(import.meta.dirname, '../..'), '')
  // loadEnv retient le NODE_ENV=development de ce .env : sans ce retrait, tout build local se croit en développement
  // et embarque ce qui lui est réservé (la co-édition simulée).
  if (userNodeEnv === undefined) {
    delete process.env['VITE_USER_NODE_ENV']
  }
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
          // React, Mantine et le reste des dépendances en fichiers séparés : un seul dépasserait le seuil d'alerte de taille.
          // L'éditeur de texte (Tiptap, ProseMirror) a son fichier, chargé à la première édition seulement.
          codeSplitting: {
            groups: [
              // Yjs et le fournisseur de co-édition : un fichier à part, chargé avec l'éditeur de page seulement.
              {
                name: 'collab',
                includeDependenciesRecursively: false,
                test: /node_modules[\\/](yjs|lib0|y-protocols|@hocuspocus|@lifeomic|isomorphic\.js|@tiptap[\\/](y-tiptap|extension-collaboration[^\\/]*))[\\/]/,
              },
              {
                name: 'editor',
                // Sans ceci le groupe emporte aussi React, que le reste de l'application charge d'emblée.
                includeDependenciesRecursively: false,
                test: /node_modules[\\/](@tiptap|prosemirror-[^\\/]+|orderedmap|rope-sequence|w3c-keyname|crelt|linkifyjs|@remirror|markdown-it|entities|mdurl|uc\.micro|linkify-it)[\\/]/,
              },
              // Le glisser-déposer du tableau et du backlog : chargé avec ces deux pages seulement.
              {
                name: 'planning',
                includeDependenciesRecursively: false,
                test: /node_modules[\\/]@dnd-kit[\\/]/,
              },
              { name: 'mantine', test: /node_modules[\\/]@mantine[\\/]/ },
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
        // Les documents de découverte OAuth des assistants, chemins exacts, comme le proxy de production.
        '^/\\.well-known/oauth-protected-resource/api/mcp$': `http://localhost:${apiPort}`,
        '^/\\.well-known/oauth-protected-resource$': `http://localhost:${apiPort}`,
        '^/\\.well-known/oauth-authorization-server$': `http://localhost:${apiPort}`,
        // La co-édition : la WebSocket passe par la même origine que l'application.
        '/collab': { target: `http://localhost:${apiPort}`, ws: true },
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
