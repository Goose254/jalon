// -- Imports internes --
import type { MoveTarget, RowAction } from '@/pages/projects/backlog/backlog.types'
import { groupKey } from '@/services/planning/backlog.service'
import type { BacklogGroup } from '@/types/planning/backlog.types'
import type { RankPlacement } from '@/types/planning/planning.types'

/** Identifiant de zone de dépôt d'un groupe. */
export const groupDropId = (key: string): string => `group:${key}`

/** Clé du groupe d'une zone de dépôt ; nulle pour tout autre identifiant. */
export const keyOfGroupDrop = (id: string): string | null =>
  id.startsWith('group:') ? id.slice('group:'.length) : null

/**
 * Place et index d'un geste de classement : `ids` sont les tickets chargés du groupe dans l'ordre. Nul quand le
 * geste ne change rien (déjà en haut, déjà en bas, ou sans voisin).
 */
export const rankMove = (
  ids: readonly string[],
  id: string,
  action: RowAction,
  more: boolean,
): { index: number; placement: RankPlacement } | null => {
  const at: number = ids.indexOf(id)
  if (at < 0) {
    return null
  }
  if (action === 'up') {
    const before: string | undefined = ids[at - 1]

    return before === undefined ? null : { index: at - 1, placement: { before } }
  }
  if (action === 'down') {
    const after: string | undefined = ids[at + 1]

    return after === undefined ? null : { index: at + 1, placement: { after } }
  }
  if (action === 'top') {
    return at === 0 ? null : { index: 0, placement: { at: 'top' } }
  }

  return at === ids.length - 1 && !more
    ? null
    : { index: ids.length - 1, placement: { at: 'bottom' } }
}

/** Groupes où une ligne du groupe donné peut aller : le backlog et les sprints, le sien excepté, hors sprint clos. */
export const moveTargets = (
  groups: readonly BacklogGroup[],
  current: string,
  backlogLabel: string,
): MoveTarget[] =>
  groups
    .filter((group: BacklogGroup): boolean => groupKey(group) !== current)
    .map((group: BacklogGroup): MoveTarget => ({
      key: groupKey(group),
      label: group.sprint?.name ?? backlogLabel,
    }))
