// -- Imports internes --
import type { PlannedField } from './jira-types.js'
import type { Prisma } from '../../database/generated/client.js'
import { loadDefinitions } from '../../fields/field-definitions.repo.js'
import { freeKey, keyFromName } from '../../fields/field-key.js'
import type { CustomFieldView } from '../../fields/fields.types.js'

/**
 * Crée les champs personnalisés du plan qui n'existent pas encore (une définition du même nom et du même genre est
 * reprise) et leurs options. Rend la définition de chaque champ importable, par identifiant Jira ; un nom pris par un
 * champ d'un autre genre n'est pas importé et figure dans `refused`.
 */
export const ensureFields = async (
  tx: Prisma.TransactionClient,
  projectId: string,
  planned: readonly PlannedField[],
): Promise<{ fields: Map<string, CustomFieldView>; refused: string[] }> => {
  const definitions = await loadDefinitions(tx, projectId)
  const taken = new Set(definitions.map((definition) => definition.key))
  const refused: string[] = []
  let position = definitions.length
  for (const field of planned) {
    if (field.kind === null) {
      continue
    }
    const found = definitions.find(
      (definition) => definition.name.toLowerCase() === field.name.toLowerCase(),
    )
    if (found !== undefined && found.kind !== field.kind) {
      refused.push(field.name)
      continue
    }
    let fieldId = found?.id
    if (fieldId === undefined) {
      const key = freeKey(keyFromName(field.name), taken)
      taken.add(key)
      const created = await tx.customField.create({
        data: {
          projectId,
          key,
          name: field.name,
          nameKey: field.name.toLowerCase(),
          kind: field.kind,
          position,
        },
        select: { id: true },
      })
      fieldId = created.id
      position += 1
    }
    if (field.kind === 'select' || field.kind === 'multi_select') {
      const known = new Set((found?.options ?? []).map((option) => option.label.toLowerCase()))
      let optionPosition = found?.options.length ?? 0
      for (const label of field.options) {
        if (!known.has(label.toLowerCase())) {
          await tx.customFieldOption.create({
            data: { fieldId, label, labelKey: label.toLowerCase(), position: optionPosition },
          })
          optionPosition += 1
        }
      }
    }
  }
  const fresh = await loadDefinitions(tx, projectId)
  const fields = new Map<string, CustomFieldView>()
  for (const field of planned) {
    const definition = fresh.find(
      (candidate) => candidate.name.toLowerCase() === field.name.toLowerCase(),
    )
    if (field.kind !== null && definition !== undefined && definition.kind === field.kind) {
      fields.set(field.jiraId, definition)
    }
  }

  return { fields, refused }
}
