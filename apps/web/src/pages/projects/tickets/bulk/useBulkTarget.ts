// -- Imports bibliothèques --
import { useState } from 'react'

// -- Imports internes --
import type { BulkSelectionState, BulkTargetState } from '@/pages/projects/tickets/bulk/bulk.types'
import { fetchIssues } from '@/services/issues/issues.service'

/** Au plus ce nombre de tickets sont rassemblés pour une action sur « tous les résultats du filtre ». */
export const EVERYTHING_MAX: number = 2000

/**
 * La cible d'une action : les tickets cochés, ou, quand la personne choisit « tous les résultats du filtre », tous
 * ceux que le filtre retient, lus page après page. Les versions lues accompagnent les identifiants.
 */
export const useBulkTarget = (projectId: string, state: BulkSelectionState): BulkTargetState => {
  const [all, setAll] = useState<readonly { id: string; version: number }[] | null>(null)
  const [gathering, setGathering] = useState<boolean>(false)
  const chosen = state.issues.filter((issue: BulkSelectionState['issues'][number]): boolean =>
    state.selection.selected.has(issue.id),
  )
  const source: readonly { id: string; version: number }[] = all ?? chosen
  const target =
    source.length === 0
      ? null
      : {
          ids: source.map((issue: { id: string; version: number }): string => issue.id),
          versions: Object.fromEntries(
            source.map((issue: { id: string; version: number }): [string, number] => [
              issue.id,
              issue.version,
            ]),
          ),
        }

  const selectEverything = (): void => {
    setGathering(true)
    void (async (): Promise<void> => {
      const found: { id: string; version: number }[] = []
      let cursor: string | null = null
      do {
        const page = await fetchIssues(projectId, state.filters, cursor)
        found.push(...page.issues)
        cursor = page.nextCursor
      } while (cursor !== null && found.length < EVERYTHING_MAX)
      setAll(found)
      setGathering(false)
    })().catch((): void => setGathering(false))
  }

  return {
    target,
    everything: all !== null,
    gathering,
    selectEverything,
    reset: (): void => setAll(null),
  }
}
