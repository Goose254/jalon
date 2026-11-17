// -- Imports bibliothèques --
import { readFile } from 'node:fs/promises'

import { z } from 'zod'

// -- Imports internes --
import { ImportRefusal } from './jira-errors.js'

const mappingSchema = z.record(z.string().min(1), z.string().min(3).max(320).nullable())

/** Le fichier de correspondance : compte Jira vers adresse d'un utilisateur Jalon, ou `null`. Adresses en minuscules. */
export const readMappingFile = async (path: string): Promise<Map<string, string | null>> => {
  let raw: unknown
  try {
    raw = JSON.parse(await readFile(path, 'utf8'))
  } catch {
    throw new ImportRefusal('The mapping file cannot be read or is not valid JSON.')
  }
  const parsed = mappingSchema.safeParse(raw)
  if (!parsed.success) {
    throw new ImportRefusal(
      'The mapping file must be a JSON object: each key a Jira account id, each value an address or null.',
    )
  }

  return new Map(
    Object.entries(parsed.data).map(([accountId, address]) => [
      accountId,
      address?.trim().toLowerCase() ?? null,
    ]),
  )
}
