// -- Imports bibliothèques --
import type { GuestScopeChoice, GuestScopeRefInput } from '@jalon/shared'

// -- Imports internes --
import type { SelectOption } from '@/components/ui/atoms/types/select.types'

/** Valeur d'un choix de portée dans une liste : le genre et l'identifiant. */
export const scopeValue = (scope: { kind: 'project' | 'space'; id: string }): string =>
  `${scope.kind}:${scope.id}`

/** La portée désignée par une valeur de liste ; `null` pour la valeur vide ou une valeur inconnue. */
export const scopeOfValue = (value: string): GuestScopeRefInput | null => {
  const [kind, id] = value.split(':')
  if ((kind !== 'project' && kind !== 'space') || id === undefined || id === '') {
    return null
  }

  return { kind, id }
}

/** Les choix d'une liste de portées, le genre en tête du nom ; `excluded` retire celles déjà rattachées. */
export const scopeOptions = (
  choices: readonly GuestScopeChoice[],
  labels: { project: string; space: string },
  excluded: readonly GuestScopeChoice[] = [],
): SelectOption[] =>
  choices
    .filter(
      (choice: GuestScopeChoice): boolean =>
        !excluded.some(
          (taken: GuestScopeChoice): boolean => scopeValue(taken) === scopeValue(choice),
        ),
    )
    .map((choice: GuestScopeChoice): SelectOption => ({
      value: scopeValue(choice),
      label: `${choice.kind === 'project' ? labels.project : labels.space} : ${choice.name}`,
    }))
