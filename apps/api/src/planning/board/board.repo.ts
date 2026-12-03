// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { BOARD_COLUMN_CAP } from './board.schemas.js'
import type { BoardQuery } from './board.schemas.js'
import type { BoardColumn, BoardView } from './board.types.js'
import { PrismaService } from '../../database/prisma.service.js'
import { doneCutoff, doneCutoffDate, doneWindowDays } from '../shared/done-window.js'
import { issuesInOrder } from '../shared/ranked-issues.repo.js'
import {
  TICKETS_FROM,
  allOf,
  boardConditions,
  doneBefore,
  inProject,
  inSprint,
  NONE,
  notArchived,
  notDoneBefore,
  notEpic,
  notSubtask,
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
        select: { sprintsEnabled: true, wipLimitsBlocking: true, autoArchiveDays: true },
      }),
      this.prisma.issueStatus.findMany({
        where: { projectId },
        select: { id: true, name: true, category: true, position: true, wipLimit: true },
        orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
      }),
      listSprintViews(this.prisma, projectId),
    ])
    const sprint = project.sprintsEnabled
      ? (sprints.find((candidate) => candidate.state === 'active') ?? null)
      : null
    // Avec les sprints, le tableau montre le sprint actif ; sans sprint actif, il est vide.
    // Les sous-tâches se montrent sous leur parent (avancement de la carte), ou comme des cartes quand on le demande.
    const now = new Date()
    const windowDays = doneWindowDays(project.autoArchiveDays)
    const cutoff = doneCutoff(now, windowDays)
    const scope: TicketCondition[] = [
      notArchived,
      ...(filter.subtasks === true ? [] : [notSubtask]),
      ...(!project.sprintsEnabled ? [] : [sprint === null ? NONE : inSprint(sprint.id)]),
    ]
    const slices = await topPerGroup(
      this.prisma,
      'status_id',
      [
        inProject(projectId),
        notEpic,
        ...scope,
        notDoneBefore(cutoff),
        ...boardConditions(filter, userId),
      ],
      [],
      BOARD_COLUMN_CAP,
    )
    // Ce que la limite d'en-cours compte : la colonne telle que le tableau la montre, sans les filtres de la personne.
    const wipRows = await this.prisma.$queryRaw<{ status_id: string; n: number }[]>`
      SELECT i."status_id", COUNT(*)::int AS n ${TICKETS_FROM}
      ${allOf([inProject(projectId), notEpic, ...scope])} GROUP BY i."status_id"`
    const wipCounts = new Map(wipRows.map((row) => [row.status_id, row.n]))
    // Les tickets terminés que la colonne replie : plus anciens que la fenêtre, avec les filtres de la personne.
    const olderRows = await this.prisma.$queryRaw<{ status_id: string; n: number }[]>`
      SELECT i."status_id", COUNT(*)::int AS n ${TICKETS_FROM}
      ${allOf([inProject(projectId), notEpic, ...scope, doneBefore(cutoff), ...boardConditions(filter, userId)])}
      GROUP BY i."status_id"`
    const olderCounts = new Map(olderRows.map((row) => [row.status_id, row.n]))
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
      wipLimitsBlocking: project.wipLimitsBlocking,
      doneWindowDays: windowDays,
      doneBefore: doneCutoffDate(now, windowDays),
      sprint,
      columns: statuses.map((status) => {
        const slice = slices.get(status.id)
        const served = byStatus.get(status.id) ?? []

        return {
          status,
          issues: served,
          total: slice?.total ?? 0,
          points: slice?.points ?? 0,
          wipCount: wipCounts.get(status.id) ?? 0,
          beyond: (slice?.total ?? 0) - served.length,
          older: olderCounts.get(status.id) ?? 0,
        }
      }),
    }
  }
}
