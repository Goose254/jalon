import { defineConfig } from 'prisma/config'

// Charge le .env de la racine du dépôt quand il existe ; l'environnement du processus garde la priorité.
try {
  process.loadEnvFile(new URL('../../.env', import.meta.url))
} catch {
  // Pas de .env : les variables viennent de l'environnement.
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: process.env['DATABASE_URL'] ?? '',
  },
})
