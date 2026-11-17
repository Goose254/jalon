// -- Imports bibliothèques --
import { useQuery, type UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import { ISSUE_KEYS } from '@/services/issues/issueKeys'
import { fetchIssues } from '@/services/issues/issues.service'
import type { IssueType } from '@/types/issues/definitions.types'
import type { Issue, IssuePage } from '@/types/issues/issues.types'

/** Epics du projet, ceux que l'on peut choisir comme parent ; la requête n'a lieu que si le projet a un type d'epic et que `enabled` le permet. */
export const useEpicsQuery = (
  projectId: string,
  types: readonly IssueType[],
  enabled: boolean = true,
): UseQueryResult<Issue[], Error> => {
  const epicTypeIds: string[] = types
    .filter((type: IssueType): boolean => type.isEpic)
    .map((type: IssueType): string => type.id)

  return useQuery<Issue[], Error>({
    queryKey: [...ISSUE_KEYS.project(projectId), 'epics', epicTypeIds],
    queryFn: async (): Promise<Issue[]> =>
      (
        await Promise.all(
          epicTypeIds.map((typeId: string): Promise<IssuePage> =>
            fetchIssues(projectId, { type: [typeId] }, null),
          ),
        )
      ).flatMap((page: IssuePage): Issue[] => page.issues),
    enabled: enabled && epicTypeIds.length > 0,
  })
}
