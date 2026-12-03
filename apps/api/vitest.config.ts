import swc from 'unplugin-swc'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  // Nest s'appuie sur les métadonnées de décorateurs, que le transformateur par défaut de Vite n'émet pas.
  plugins: [swc.vite()],
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          environment: 'node',
          include: ['test/unit/**/*.test.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'api',
          environment: 'node',
          include: ['test/api/**/*.test.ts', 'test/authz/**/*.test.ts'],
          globalSetup: ['test/support/global-setup.ts', 'test/support/tls-setup.ts'],
          setupFiles: ['test/support/env.ts'],
          // Les fichiers partagent une même base : ils s'exécutent l'un après l'autre.
          fileParallelism: false,
        },
      },
    ],
  },
})
