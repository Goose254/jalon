// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { ReportsIndex } from './reports.types.js'
import { PrismaService } from '../database/prisma.service.js'

/** Sprints et versions proposés au plus dans les choix des rapports. */
export const REPORT_CHOICES_MAX = 50

/** Ce que le projet a de mesurable : les sprints démarrés, les versions, et la présence de tickets. */
@Injectable()
export class ReportsIndexRepo {
  constructor(private readonly prisma: PrismaService) {}

  async read(projectId: string): Promise<ReportsIndex> {
    const [sprints, versions, issues] = await Promise.all([
      this.prisma.sprint.findMany({
        where: { projectId, state: { in: ['active', 'closed'] } },
        orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
        take: REPORT_CHOICES_MAX,
        select: { id: true, name: true, state: true, startedAt: true, completedAt: true },
      }),
      this.prisma.version.findMany({
        where: { projectId },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: REPORT_CHOICES_MAX,
        select: { id: true, name: true, state: true },
      }),
      this.prisma.issue.count({ where: { projectId }, take: 1 }),
    ])

    return {
      available: sprints.length > 0 || versions.length > 0 || issues > 0,
      sprints: sprints.map((sprint) => ({
        ...sprint,
        startedAt: sprint.startedAt?.toISOString() ?? null,
        completedAt: sprint.completedAt?.toISOString() ?? null,
      })),
      versions,
      hasIssues: issues > 0,
    }
  }
}
