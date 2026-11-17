// -- Imports internes --
import { parseBacklog } from '@/schemas/planning/board.schemas'
import { apiClient } from '@/services/api/client'
import type { Backlog, BacklogDepth, BacklogGroup } from '@/types/planning/backlog.types'

/** Clé d'un groupe dans les profondeurs et dans l'adresse de lecture : `backlog` ou l'identifiant du sprint. */
export const groupKey = (group: BacklogGroup): string => group.id ?? 'backlog'

const backlogPath = (projectId: string): string =>
  `/projects/${encodeURIComponent(projectId)}/backlog`

/** Suite d'un groupe, après le curseur donné. */
const fetchGroupPage = async (
  projectId: string,
  key: string,
  cursor: string,
): Promise<BacklogGroup | undefined> =>
  parseBacklog(
    await apiClient.get<unknown>(backlogPath(projectId), { params: { group: key, cursor } }),
  ).groups.find((group: BacklogGroup): boolean => groupKey(group) === key)

/** Prolonge un groupe d'autant de pages que la personne en a demandé. */
const extendGroup = async (
  projectId: string,
  group: BacklogGroup,
  pages: number,
): Promise<BacklogGroup> => {
  let current: BacklogGroup = group
  for (let page = 0; page < pages && current.nextCursor !== null; page += 1) {
    const next: BacklogGroup | undefined = await fetchGroupPage(
      projectId,
      groupKey(group),
      current.nextCursor,
    )
    if (next === undefined) {
      break
    }
    current = {
      ...current,
      issues: [...current.issues, ...next.issues],
      nextCursor: next.nextCursor,
    }
  }

  return current
}

/** Le backlog : la première page de chaque groupe, puis les pages que la personne a demandées en plus. */
export const fetchBacklog = async (projectId: string, depth: BacklogDepth): Promise<Backlog> => {
  const first: Backlog = parseBacklog(await apiClient.get<unknown>(backlogPath(projectId)))
  const groups: BacklogGroup[] = await Promise.all(
    first.groups.map((group: BacklogGroup): Promise<BacklogGroup> =>
      extendGroup(projectId, group, depth[groupKey(group)] ?? 0),
    ),
  )

  return { ...first, groups }
}
