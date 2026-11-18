// -- Imports bibliothèques --
import { readFile } from 'node:fs/promises'

import { z } from 'zod'

// -- Imports internes --
import { ImportRefusal } from './jira-errors.js'

const peopleSchema = z.record(z.string().min(1), z.string().min(3).max(320).nullable())

/** Lit le fichier de correspondance tel quel : du JSON, sans en regarder la forme. */
export const readMappingJson = async (path: string): Promise<unknown> => {
  try {
    return JSON.parse(await readFile(path, 'utf8'))
  } catch {
    throw new ImportRefusal('The mapping file cannot be read or is not valid JSON.')
  }
}

/** Vrai pour un fichier à sections (`people`, et `spaces` pour Confluence) plutôt que la liste de personnes seule. */
export const hasSections = (raw: unknown): raw is Record<string, unknown> =>
  typeof raw === 'object' &&
  raw !== null &&
  !Array.isArray(raw) &&
  ('people' in raw || 'spaces' in raw)

/** La section des personnes : compte Atlassian vers adresse d'un utilisateur Jalon, ou `null`. Adresses en minuscules. */
export const parsePeople = (raw: unknown): Map<string, string | null> => {
  const parsed = peopleSchema.safeParse(hasSections(raw) ? (raw['people'] ?? {}) : raw)
  if (!parsed.success) {
    throw new ImportRefusal(
      'The mapping file must be a JSON object: each key an Atlassian account id, each value an address or null.',
    )
  }

  return new Map(
    Object.entries(parsed.data).map(([accountId, address]) => [
      accountId,
      address?.trim().toLowerCase() ?? null,
    ]),
  )
}

/**
 * Le fichier de correspondance : compte Jira vers adresse d'un utilisateur Jalon, ou `null`. Le fichier est soit la
 * liste elle-même, soit un objet à sections dont `people` est cette liste : le même fichier sert à l'import Confluence.
 */
export const readMappingFile = async (path: string): Promise<Map<string, string | null>> =>
  parsePeople(await readMappingJson(path))
