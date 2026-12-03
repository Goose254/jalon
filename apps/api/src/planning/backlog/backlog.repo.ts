// -- Imports bibliothèques --
import { Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import type { BacklogQuery } from './backlog.schemas.js'
import type { BacklogGroup, BacklogView } from './backlog.types.js'
import { PrismaService } from '../../database/prisma.service.js'
import { decodeRankCursor, encodeRankCursor } from '../shared/rank-cursor.js'
import { issuesInOrder } from '../shared/ranked-issues.repo.js'
import {
  afterRank,
  inProject,
  notDone,
  notEpic,
  notSubtask,
} from '../shared/ticket-conditions.repo.js'
import { topPerGroup } from '../shared/top-per-group.repo.js'
import { listSprintViews } from '../sprints/sprint-view.repo.js'

/**
 * Lecture du backlog : les tickets non terminés (hors epics) dans l'ordre du rang. Avec les sprints, un groupe par
 * sprint ouvert (l'actif, puis les planifiés dans leur ordre) puis le backlog ; sans, le backlog seul. Un nombre fixe
 * de requêtes quel que soit le nombre de tickets ou de groupes.
 */
@Injectable()
export class BacklogRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** `null` quand le curseur n'est pas d'un groupe de cette liste. */
  async read(projectId: string, query: BacklogQuery): Promise<BacklogView | null> {
    const after = query.cursor === undefined ? undefined : decodeRankCursor(query.cursor)
    if (after === null) {
      return null
    }
    const [project, sprints] = await Promise.all([
      this.prisma.project.findUniqueOrThrow({
        where: { id: projectId },
        select: { sprintsEnabled: true },
      }),
      listSprintViews(this.prisma, projectId),
    ])
    const open = project.sprintsEnabled ? sprints.filter((sprint) => sprint.state !== 'closed') : []
    const wanted =
      query.group === undefined ? undefined : query.group === 'backlog' ? null : query.group
    if (wanted != null && !open.some((sprint) => sprint.id === wanted)) {
      throw new NotFoundException()
    }
    const slices = await topPerGroup(
      this.prisma,
      'open_sprint',
      [inProject(projectId), notEpic, notSubtask, notDone],
      after === undefined ? [] : [afterRank(after.rank, after.number)],
      query.limit + 1,
    )
    const defined: { id: string | null; sprint: (typeof open)[number] | null }[] = [
      ...open.map((sprint) => ({ id: sprint.id, sprint })),
      { id: null, sprint: null },
    ].filter((group) => wanted === undefined || group.id === wanted)
    const served = defined.map((group) => {
      const slice = slices.get(group.id)

      return { group, slice, ids: slice?.ids.slice(0, query.limit) ?? [] }
    })
    const issues = await issuesInOrder(
      this.prisma,
      projectId,
      served.flatMap((entry) => entry.ids),
    )
    const byId = new Map(issues.map((issue) => [issue.id, issue]))

    return {
      sprintsEnabled: project.sprintsEnabled,
      groups: served.map(({ group, slice, ids }): BacklogGroup => {
        const page = ids.flatMap((id) => byId.get(id) ?? [])
        const last = page.at(-1)

        return {
          id: group.id,
          kind: group.id === null ? 'backlog' : 'sprint',
          sprint: group.sprint,
          issues: page,
          total: slice?.total ?? 0,
          points: slice?.points ?? 0,
          nextCursor:
            (slice?.ids.length ?? 0) > query.limit && last !== undefined
              ? encodeRankCursor({ rank: last.rank, number: last.number })
              : null,
        }
      }),
    }
  }
}
