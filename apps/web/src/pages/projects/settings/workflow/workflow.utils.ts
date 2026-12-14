// -- Imports internes --
import type { TransitionWarning } from '@/pages/projects/settings/workflow/workflow.types'
import type { GrantableRole } from '@/types/projects/projects.types'
import type { IssueStatus, Transition } from '@/types/workflow/workflow.types'
import { compareText } from '@/utils/locale.utils'
import { roleLabel } from '@/utils/roleLabels'

/** Statuts dans l'ordre d'affichage : par position. */
export const sortedStatuses = (statuses: readonly IssueStatus[]): IssueStatus[] =>
  [...statuses].sort((a: IssueStatus, b: IssueStatus): number => a.position - b.position)

/** Transitions rangées par statut d'arrivée, puis de départ (« n'importe quel statut » d'abord), puis par nom. */
export const sortedTransitions = (
  transitions: readonly Transition[],
  statuses: readonly IssueStatus[],
): Transition[] => {
  const rank = (id: string | null): number =>
    id === null
      ? -1
      : (statuses.find((status: IssueStatus): boolean => status.id === id)?.position ?? 0)

  return [...transitions].sort(
    (a: Transition, b: Transition): number =>
      rank(a.toStatusId) - rank(b.toStatusId) ||
      rank(a.fromStatusId) - rank(b.fromStatusId) ||
      compareText(a.name, b.name),
  )
}

/** Noms des rôles d'une transition, système en français ; un rôle inconnu de la liste est compté à part. */
export const namedRoles = (
  roleIds: readonly string[],
  roles: readonly GrantableRole[] | null,
): { names: string[]; unknown: number } => {
  const names: string[] = []
  let unknown: number = 0
  roleIds.forEach((id: string): void => {
    const role: GrantableRole | undefined = roles?.find(
      (candidate: GrantableRole): boolean => candidate.id === id,
    )
    if (role === undefined) {
      unknown += 1
    } else {
      names.push(roleLabel(role))
    }
  })

  return { names, unknown }
}

/** Un passage sans rôle nommé est ouvert à toute personne pouvant déplacer des tickets. */
const isOpen = (transition: Transition): boolean => transition.roleIds.length === 0

/** Un passage ouvert qui couvre déjà `transition` : même arrivée, et il part de n'importe où ou du même statut. */
const coveredBy = (transition: Transition, other: Transition): boolean =>
  other.id !== transition.id &&
  isOpen(other) &&
  other.toStatusId === transition.toStatusId &&
  (other.fromStatusId === null || other.fromStatusId === transition.fromStatusId)

/**
 * Règles qui ne mènent nulle part : un statut sans passage entrant est inatteignable, et un passage
 * restreint à des rôles ne sert à rien quand un passage ouvert mène déjà au même statut.
 */
export const transitionWarnings = (
  statuses: readonly IssueStatus[],
  transitions: readonly Transition[],
): TransitionWarning[] => {
  const warnings: TransitionWarning[] = []
  sortedStatuses(statuses).forEach((status: IssueStatus): void => {
    if (
      !transitions.some((transition: Transition): boolean => transition.toStatusId === status.id)
    ) {
      warnings.push({ kind: 'unreachable', status })
    }
  })
  sortedTransitions(transitions, statuses).forEach((transition: Transition): void => {
    const status: IssueStatus | undefined = statuses.find(
      (candidate: IssueStatus): boolean => candidate.id === transition.toStatusId,
    )
    if (
      status !== undefined &&
      !isOpen(transition) &&
      transitions.some((other: Transition): boolean => coveredBy(transition, other))
    ) {
      warnings.push({ kind: 'pointless', transition, status })
    }
  })

  return warnings
}

/** Mêmes éléments, même ordre : vrai quand deux listes de rôles désignent les mêmes rôles. */
export const sameRoles = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((id: string): boolean => b.includes(id))
