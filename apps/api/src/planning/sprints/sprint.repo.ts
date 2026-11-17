// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { listSprintViews, loadSprintView } from './sprint-view.repo.js'
import type { CreateSprintBody, UpdateSprintBody } from './sprint.schemas.js'
import type { SprintView } from './sprint.types.js'
import { PrismaService } from '../../database/prisma.service.js'
import { toDate } from '../../issues/issue-data.repo.js'
import { lockProject } from '../../workflow/project-counter.repo.js'
import { recordPlanning } from '../shared/planning-audit.repo.js'
import { fromDay } from '../shared/planning-date.js'
import { Refusal } from '../shared/refusal.js'

/** Sprints d'un projet : lecture, création, réglages, ordre des planifiés et activation. Toute écriture se fait sous le verrou du projet. */
@Injectable()
export class SprintRepo {
  constructor(private readonly prisma: PrismaService) {}

  async enabled(projectId: string): Promise<boolean> {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { sprintsEnabled: true },
    })

    return project?.sprintsEnabled ?? false
  }

  list(projectId: string): Promise<SprintView[]> {
    return listSprintViews(this.prisma, projectId)
  }

  find(projectId: string, id: string): Promise<SprintView | null> {
    return loadSprintView(this.prisma, projectId, id)
  }

  async create(projectId: string, actorId: string, body: CreateSprintBody): Promise<SprintView> {
    return this.prisma.$transaction(async (tx) => {
      await lockProject(tx, projectId)
      const project = await tx.project.findUniqueOrThrow({
        where: { id: projectId },
        select: { sprintsEnabled: true },
      })
      if (!project.sprintsEnabled) {
        throw new Refusal('sprints_disabled')
      }
      const last = await tx.sprint.aggregate({
        where: { projectId, state: 'planned' },
        _max: { position: true },
      })
      const created = await tx.sprint.create({
        data: {
          projectId,
          name: body.name,
          goal: body.goal ?? '',
          position: (last._max.position ?? -1) + 1,
          ...(body.startDate == null ? {} : { startDate: toDate(body.startDate) }),
          ...(body.endDate == null ? {} : { endDate: toDate(body.endDate) }),
        },
        select: { id: true },
      })
      await recordPlanning(tx, actorId, 'sprint.create', 'sprint', created.id, {
        projectId,
        name: body.name,
      })

      return (await loadSprintView(tx, projectId, created.id)) as SprintView
    })
  }

  /** Planifié : tous les réglages ; actif : le nom, l'objectif et la fin ; clos : rien. */
  async update(
    projectId: string,
    actorId: string,
    id: string,
    body: UpdateSprintBody,
  ): Promise<SprintView> {
    return this.prisma.$transaction(async (tx) => {
      await lockProject(tx, projectId)
      const sprint = await tx.sprint.findFirst({ where: { id, projectId } })
      if (sprint === null) {
        throw new Refusal('not_found')
      }
      if (sprint.state === 'closed') {
        throw new Refusal('sprint_closed')
      }
      if (sprint.state === 'active' && body.startDate !== undefined) {
        throw new Refusal('invalid')
      }
      const start = body.startDate === undefined ? fromDay(sprint.startDate) : body.startDate
      const end = body.endDate === undefined ? fromDay(sprint.endDate) : body.endDate
      if (start !== null && end !== null && end <= start) {
        throw new Refusal('invalid')
      }
      await tx.sprint.update({
        where: { id },
        data: {
          ...(body.name === undefined ? {} : { name: body.name }),
          ...(body.goal === undefined ? {} : { goal: body.goal }),
          ...(body.startDate === undefined
            ? {}
            : { startDate: body.startDate === null ? null : toDate(body.startDate) }),
          ...(body.endDate === undefined
            ? {}
            : { endDate: body.endDate === null ? null : toDate(body.endDate) }),
        },
      })
      await recordPlanning(tx, actorId, 'sprint.update', 'sprint', id, {
        projectId,
        fields: Object.keys(body).sort(),
      })

      return (await loadSprintView(tx, projectId, id)) as SprintView
    })
  }

  /** `ids` est l'ordre complet des sprints planifiés du projet : ni un de moins, ni un de plus. */
  async reorder(projectId: string, actorId: string, ids: readonly string[]): Promise<SprintView[]> {
    return this.prisma.$transaction(async (tx) => {
      await lockProject(tx, projectId)
      const planned = await tx.sprint.findMany({
        where: { projectId, state: 'planned' },
        select: { id: true },
      })
      const known = new Set(planned.map((sprint) => sprint.id))
      if (
        new Set(ids).size !== ids.length ||
        ids.length !== known.size ||
        ids.some((id) => !known.has(id))
      ) {
        throw new Refusal('invalid')
      }
      for (const [position, id] of ids.entries()) {
        await tx.sprint.update({ where: { id }, data: { position } })
      }
      await recordPlanning(tx, actorId, 'sprint.reorder', 'project', projectId, {
        projectId,
        ids: [...ids],
      })

      return listSprintViews(tx, projectId)
    })
  }

  /** Active ou coupe les sprints ; couper est refusé tant qu'un sprint est actif ou que des tickets sont dans un sprint planifié. */
  async setEnabled(projectId: string, actorId: string, enabled: boolean): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      await lockProject(tx, projectId)
      const project = await tx.project.findUniqueOrThrow({
        where: { id: projectId },
        select: { sprintsEnabled: true },
      })
      if (project.sprintsEnabled === enabled) {
        return enabled
      }
      if (!enabled) {
        const [active, planned] = await Promise.all([
          tx.sprint.count({ where: { projectId, state: 'active' } }),
          tx.issue.count({ where: { projectId, sprint: { state: 'planned' } } }),
        ])
        if (active > 0 || planned > 0) {
          throw new Refusal('sprints_in_use')
        }
      }
      await tx.project.update({ where: { id: projectId }, data: { sprintsEnabled: enabled } })
      await recordPlanning(tx, actorId, 'project.sprints_enabled', 'project', projectId, {
        projectId,
        enabled,
      })

      return enabled
    })
  }
}
