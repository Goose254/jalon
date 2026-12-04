// -- Imports bibliothèques --
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import type { SelfAssignee } from '@/hooks/issues/types'
import { useAuthStore } from '@/store/useAuthStore'
import type { AuthState } from '@/types/auth/auth.types'
import type { UserRef } from '@/types/issues/issues.types'

/**
 * La personne connectée telle que la liste des personnes désignables la porte, quand elle y figure et n'est pas déjà
 * `currentId` ; nul sinon. Ne propose donc jamais quelqu'un que le serveur refuserait comme responsable.
 */
export const selfCandidate = (
  people: readonly UserRef[],
  userId: string | null,
  currentId: string | null,
): UserRef | null => {
  if (userId === null || userId === currentId) {
    return null
  }

  return people.find((person: UserRef): boolean => person.id === userId) ?? null
}

/**
 * Raccourci « M'assigner » d'une liste de responsables : la personne connectée quand elle est désignable et pas déjà
 * choisie, et l'option à épingler en tête de la liste, vide sinon.
 */
export const useSelfAssignee = (
  people: readonly UserRef[],
  currentId: string | null,
): SelfAssignee => {
  const { t } = useTranslation()
  const userId: string | null = useAuthStore(
    (state: AuthState): string | null => state.user?.id ?? null,
  )
  const person: UserRef | null = selfCandidate(people, userId, currentId)
  const options: SelectOption[] =
    person === null
      ? []
      : [{ value: person.id, label: t('pickers.self.option', { name: person.displayName }) }]

  return { person, options }
}
