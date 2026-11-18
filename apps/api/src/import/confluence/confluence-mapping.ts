/*
 * Le fichier de correspondance de l'import Confluence : le même objet à sections que celui de Jira. `people` associe
 * un compte Atlassian à l'adresse d'un utilisateur Jalon ; `spaces` dit où va chaque espace Confluence, par sa clé :
 * la base de connaissances d'un projet (`{ "project": "ABC" }`), un espace autonome (`{ "key": "WIKI", "name": "..." }`)
 * ou nulle part (`null`). Un espace que le fichier ne nomme pas n'est pas importé.
 */

// -- Imports bibliothèques --
import { SPACE_KEY_PATTERN, isProjectKey } from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import type { SpaceTarget } from './confluence-types.js'
import { ImportRefusal } from '../jira/jira-errors.js'
import { hasSections, parsePeople, readMappingJson } from '../jira/mapping-file.js'

const targetSchema = z.union([
  z.null(),
  z.strictObject({ project: z.string().refine(isProjectKey) }),
  z.strictObject({
    key: z.string().regex(SPACE_KEY_PATTERN),
    name: z.string().trim().min(1).max(120),
    description: z.string().max(4000).optional(),
  }),
])

const spacesSchema = z.record(z.string().min(1), targetSchema)

export type ConfluenceMapping = {
  people: Map<string, string | null>
  spaces: Map<string, SpaceTarget>
}

const targetOf = (value: z.infer<typeof targetSchema>): SpaceTarget =>
  value === null
    ? { kind: 'skip' }
    : 'project' in value
      ? { kind: 'project', projectKey: value.project }
      : { kind: 'space', key: value.key, name: value.name, description: value.description ?? '' }

/** Une cible désignée par deux espaces Confluence : la clé de la base de connaissances ou de l'espace autonome. */
const targetId = (target: SpaceTarget): string | null =>
  target.kind === 'project' ? target.projectKey : target.kind === 'space' ? target.key : null

/** Lit le fichier ; sans fichier, personne n'est relié et aucun espace n'est nommé. */
export const readConfluenceMapping = async (path: string | null): Promise<ConfluenceMapping> => {
  if (path === null) {
    return { people: new Map(), spaces: new Map() }
  }
  const raw = await readMappingJson(path)
  const people = parsePeople(raw)
  const parsed = spacesSchema.safeParse(hasSections(raw) ? (raw['spaces'] ?? {}) : {})
  if (!parsed.success) {
    throw new ImportRefusal(
      'The mapping file "spaces" section must map each Confluence space key to { "project": KEY }, { "key": KEY, "name": NAME } or null.',
    )
  }
  const spaces = new Map(
    Object.entries(parsed.data).map(([key, value]) => [key, targetOf(value)] as const),
  )
  const seen = new Set<string>()
  for (const target of spaces.values()) {
    const id = targetId(target)
    if (id !== null && seen.has(id)) {
      throw new ImportRefusal(`The mapping file sends two Confluence spaces to ${id}.`)
    }
    if (id !== null) {
      seen.add(id)
    }
  }

  return { people, spaces }
}
