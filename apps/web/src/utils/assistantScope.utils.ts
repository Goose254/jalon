// -- Imports internes --
import type { AssistantLimits, AssistantScopeItem } from '@/types/assistants/assistants.types'

/** Libellés d'une portée, traduits par l'appelant. */
export type AssistantScopeLabels = {
  /** Portée sans limite */
  all: string
  /** Élément qui n'existe plus */
  removed: string
}

const itemLabel = (item: AssistantScopeItem, removed: string): string =>
  item.key ?? item.name ?? removed

/** Ce qu'une connexion atteint, en une ligne : tous les projets et espaces, ou les clés de ceux choisis. */
export const scopeLabel = (limits: AssistantLimits | null, labels: AssistantScopeLabels): string =>
  limits === null
    ? labels.all
    : [...limits.projects, ...limits.spaces]
        .map((item: AssistantScopeItem): string => itemLabel(item, labels.removed))
        .join(', ')
