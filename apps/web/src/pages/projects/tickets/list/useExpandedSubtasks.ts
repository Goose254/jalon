// -- Imports bibliothèques --
import { useState } from 'react'
import { useQueries, type UseQueryOptions } from '@tanstack/react-query'

// -- Imports internes --
import type { ExpandedSubtasks } from '@/pages/projects/tickets/list/list.types'
import { ISSUE_KEYS } from '@/services/issues/issueKeys'
import { fetchIssues } from '@/services/issues/issues.service'
import type { Issue, IssueFilters, IssuePage } from '@/types/issues/issues.types'

const subtasksOf = (parentId: string): IssueFilters => ({
  parent: parentId,
  sort: 'number',
  order: 'asc',
})

/**
 * Sous-tâches dépliées sur place sous leur parent : la première page de chacune se lit quand on déplie, et `withChildren`
 * rend la liste des tickets avec leurs sous-tâches dépliées juste après le parent.
 */
export const useExpandedSubtasks = (projectId: string): ExpandedSubtasks => {
  const [expanded, setExpanded] = useState<readonly string[]>([])
  const pages = useQueries({
    queries: expanded.map((parentId: string): UseQueryOptions<IssuePage> => ({
      queryKey: ISSUE_KEYS.list(projectId, subtasksOf(parentId)),
      queryFn: (): Promise<IssuePage> => fetchIssues(projectId, subtasksOf(parentId), null),
    })),
  })
  const childrenOf = new Map<string, Issue[]>(
    expanded.map((parentId: string, index: number): [string, Issue[]] => [
      parentId,
      pages[index]?.data?.issues ?? [],
    ]),
  )

  return {
    expanded: new Set<string>(expanded),
    toggle: (parentId: string): void =>
      setExpanded((current: readonly string[]): readonly string[] =>
        current.includes(parentId)
          ? current.filter((id: string): boolean => id !== parentId)
          : [...current, parentId],
      ),
    withChildren: (issues: readonly Issue[]): Issue[] =>
      issues.flatMap((issue: Issue): Issue[] => [issue, ...(childrenOf.get(issue.id) ?? [])]),
  }
}
