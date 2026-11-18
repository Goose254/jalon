// -- Imports bibliothèques --
import { documentSchema, pageDocumentSchema } from '@jalon/editor'
import { z } from 'zod'
import type { ZodType } from 'zod'

// Les documents de texte riche sont validés par des schémas que Zod ne sait pas décrire seuls : on leur attache
// une description une fois pour toutes, et le même schéma sert à valider les requêtes et à les documenter.
z.globalRegistry.add(documentSchema, {
  id: 'Document',
  type: 'object',
  description:
    'Rich text document (editor JSON). Validated by the server; an invalid document is refused as a whole.',
})
z.globalRegistry.add(pageDocumentSchema, {
  id: 'PageDocument',
  type: 'object',
  description: 'Page content document (editor JSON). Validated by the server, images included.',
})

type JsonSchema = Record<string, unknown>

/** Les schémas nommés collectés pendant la génération, par nom. */
export type Components = Record<string, JsonSchema>

const REF_PREFIX = '#/$defs/'
const COMPONENT_PREFIX = '#/components/schemas/'

const retarget = (node: unknown): unknown => {
  if (Array.isArray(node)) {
    return node.map(retarget)
  }
  if (typeof node === 'object' && node !== null) {
    return Object.fromEntries(
      Object.entries(node).map(([key, value]) => [
        key,
        key === '$ref' && typeof value === 'string' && value.startsWith(REF_PREFIX)
          ? `${COMPONENT_PREFIX}${value.slice(REF_PREFIX.length)}`
          : retarget(value),
      ]),
    )
  }

  return node
}

/**
 * Le schéma JSON (2020-12, le dialecte d'OpenAPI 3.1) d'un schéma Zod : `input` pour une requête, `output` pour une
 * réponse. Les schémas nommés vont dans `components`, les références pointent vers eux.
 */
export const jsonSchemaOf = (
  schema: ZodType,
  io: 'input' | 'output',
  components: Components,
): JsonSchema => {
  const generated = z.toJSONSchema(schema, {
    target: 'draft-2020-12',
    io,
    unrepresentable: 'any',
  }) as JsonSchema & { $defs?: Components; $schema?: string }
  const { $defs, $schema: _dialect, ...schemaOnly } = generated
  for (const [name, definition] of Object.entries($defs ?? {})) {
    components[name] = retarget(definition) as JsonSchema
  }

  return retarget(schemaOnly) as JsonSchema
}
