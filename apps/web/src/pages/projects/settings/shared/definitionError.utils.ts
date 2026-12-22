// -- Imports internes --
import type { DefinitionErrorKey } from '@/pages/projects/settings/shared/shared.types'
import { reasonOf, statusOf } from '@/services/api/error.utils'

const REASONS: readonly DefinitionErrorKey[] = [
  'name_taken',
  'limit_reached',
  'last_status',
  'last_done_status',
  'status_in_use',
  'type_in_use',
  'epic_has_children',
  'field_in_use',
  'option_in_use',
  'template_limit',
  'automation_limit',
  'automation_invalid',
  'recurrence_limit',
  'recurrence_invalid',
  'project_archived',
]

const BY_STATUS: Readonly<Record<number, DefinitionErrorKey>> = {
  403: 'forbidden',
  404: 'notFound',
  429: 'tooMany',
}

/**
 * Clé du texte d'un refus : motif nommé d'un 409, droit retiré en cours de route (403), élément disparu
 * (404), limite de débit (429), sinon échec générique.
 */
export const definitionErrorKey = (error: Error): DefinitionErrorKey => {
  const reason: string | undefined = reasonOf(error)
  const named: DefinitionErrorKey | undefined = REASONS.find(
    (known: DefinitionErrorKey): boolean => known === reason,
  )
  if (named !== undefined) {
    return named
  }

  return BY_STATUS[statusOf(error) ?? 0] ?? 'generic'
}
