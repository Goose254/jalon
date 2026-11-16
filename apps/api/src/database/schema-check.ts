// -- Imports bibliothèques --
import { readdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

// -- Imports internes --
import type { PrismaService } from './prisma.service.js'
import { compareMigrations, describeSchemaDiff } from './schema-diff.js'

/** Dossier des migrations embarquées : à côté de `dist/` dans l'image, à côté de `src/` en développement. */
export const CARRIED_MIGRATIONS_DIR = fileURLToPath(
  new URL('../../prisma/migrations', import.meta.url),
)

/** Noms des migrations que l'image embarque : les sous-dossiers horodatés du dossier de migrations. */
export const listCarriedMigrations = async (dir: string): Promise<string[]> => {
  const entries = await readdir(dir, { withFileTypes: true })
  return entries
    .filter((entry) => entry.isDirectory() && /^\d{14}_/.test(entry.name))
    .map((entry) => entry.name)
}

/** Noms des migrations menées à terme dans la base ; vide tant que la base n'a jamais été migrée. */
export const listAppliedMigrations = async (prisma: PrismaService): Promise<string[]> => {
  const table = await prisma.$queryRaw<{ present: boolean }[]>`
    SELECT to_regclass('public._prisma_migrations') IS NOT NULL AS present`
  if (table[0]?.present !== true) {
    return []
  }
  const rows = await prisma.$queryRaw<{ migration_name: string }[]>`
    SELECT migration_name FROM _prisma_migrations
    WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`
  return rows.map((row) => row.migration_name)
}

/** Message d'incompatibilité entre la base et l'image, ou `null` quand elles correspondent. */
export const checkSchema = async (
  prisma: PrismaService,
  dir: string = CARRIED_MIGRATIONS_DIR,
): Promise<string | null> => {
  const [applied, carried] = await Promise.all([
    listAppliedMigrations(prisma),
    listCarriedMigrations(dir),
  ])
  return describeSchemaDiff(compareMigrations(applied, carried))
}
