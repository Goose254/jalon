// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { BOARD_COLUMN_CAP } from './board.schemas.js'
import type { BoardQuery } from './board.schemas.js'
import type { BoardColumn, BoardView } from './board.types.js'
import { PrismaService } from '../../database/prisma.service.js'
import { issuesInOrder } from '../shared/ranked-issues.repo.js'
import {
  boardConditions,
  inProject,
  inSprint,
  NONE,
  notEpic,
} from '../shared/ticket-conditions.repo.js'
import type { TicketCondition } from '../shared/ticket-conditions.repo.js'
import { topPerGroup } from '../shared/top-per-group.repo.js'
import { listSprintViews } from '../sprints/sprint-view.repo.js'

/** Lecture du tableau : les statuts du projet en colonnes, un nombre fixe de requêtes quel que soit le nombre de tickets. */
@Injectable()
export class BoardRepo {
  constructor(private readonly prisma: PrismaService) {}

  async read(projectId: string, userId: string, filter: BoardQuery): Promise<BoardView> {
    const [project, statuses, sprints] = await Promise.all([
      this.prisma.project.findUniqueOrThrow({
        where: { id: projectId },
        select: { sprintsEnabled: true },
      }),
      this.prisma.issueStatus.findMany({
        where: { projectId },
        select: { id: true, name: true, category: true, position: true },
        orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
      }),
      listSprintViews(this.prisma, projectId),
    ])
    const sprint = project.sprintsEnabled
      ? (sprints.find((candidate) => candidate.state === 'active') ?? null)
      : null
    // Avec les sprints, le tableau montre le sprint actif ; sans sprint actif, il est vide.
    const scope: TicketCondition[] = !project.sprintsEnabled
      ? []
      : [sprint === null ? NONE : inSprint(sprint.id)]
    const slices = await topPerGroup(
      this.prisma,
      'status_id',
      [inProject(projectId), notEpic, ...scope, ...boardConditions(filter, userId)],
      [],
      BOARD_COLUMN_CAP,
    )
    const issues = await issuesInOrder(
      this.prisma,
      projectId,
      [...slices.values()].flatMap((slice) => slice.ids),
    )
    const byStatus = new Map<string, BoardColumn['issues']>()
    for (const issue of issues) {
      byStatus.set(issue.status.id, [...(byStatus.get(issue.status.id) ?? []), issue])
    }

    return {
      sprintsEnabled: project.sprintsEnabled,
      sprint,
      columns: statuses.map((status) => {
        const slice = slices.get(status.id)
        const served = byStatus.get(status.id) ?? []

        return {
          status,
          issues: served,
          total: slice?.total ?? 0,
          points: slice?.points ?? 0,
          beyond: (slice?.total ?? 0) - served.length,
        }
      }),
    }
  }
}
