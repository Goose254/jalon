// -- Imports bibliothèques --
import { formatIssueKey } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { loadSprintView } from './sprint-view.repo.js'
import type { CompleteSprintBody, StartSprintBody } from './sprint.schemas.js'
import type { SprintView } from './sprint.types.js'
import { Prisma } from '../../database/generated/client.js'
import { PrismaService } from '../../database/prisma.service.js'
import { toDate } from '../../issues/issue-data.repo.js'
import { OutboxWriter } from '../../outbox/outbox-writer.repo.js'
import { lockProject } from '../../workflow/project-counter.repo.js'
import { recordPlanning } from '../shared/planning-audit.repo.js'
import { Refusal } from '../shared/refusal.js'
import { moveTickets } from '../shared/ticket-history.repo.js'

type Phase = 'start' | 'end'

const isUniqueViolation = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002'

/**
 * Prend la photo des tickets du sprint (clé, titre, points, terminé ou non) ; rend les tickets non terminés et le
 * nombre de points de la photo.
 */
const takeSnapshot = async (
  tx: Prisma.TransactionClient,
  projectId: string,
  sprintId: string,
  phase: Phase,
): Promise<{ unfinished: string[]; issues: number; points: number }> => {
  const [project, issues] = await Promise.all([
    tx.project.findUniqueOrThrow({ where: { id: projectId }, select: { key: true } }),
    tx.issue.findMany({
      where: { projectId, sprintId },
      select: {
        id: true,
        number: true,
        title: true,
        points: true,
        status: { select: { category: true } },
      },
    }),
  ])
  await tx.sprintIssueSnapshot.createMany({
    data: issues.map((issue) => ({
      sprintId,
      phase,
      issueId: issue.id,
      issueKey: formatIssueKey(project.key, issue.number),
      title: issue.title,
      points: issue.points,
      done: issue.status.category === 'done',
    })),
  })

  return {
    unfinished: issues.filter((issue) => issue.status.category !== 'done').map((issue) => issue.id),
    issues: issues.length,
    points: issues.reduce((sum, issue) => sum + (issue.points?.toNumber() ?? 0), 0),
  }
}

/** Démarrage, clôture et suppression d'un sprint : chacun dans une transaction sous le verrou du projet. */
@Injectable()
export class SprintLifecycleRepo {
  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxWriter,
  ) {}

  /** Démarre un sprint planifié s'il n'y en a pas déjà un d'actif, et prend la photo de départ. */
  async start(
    projectId: string,
    actorId: string,
    id: string,
    body: StartSprintBody,
  ): Promise<SprintView> {
    try {
      return await this.outbox.transaction(async (tx) => {
        await lockProject(tx, projectId)
        const sprint = await tx.sprint.findFirst({ where: { id, projectId } })
        if (sprint === null) {
          throw new Refusal('not_found')
        }
        if (sprint.state !== 'planned') {
          throw new Refusal('sprint_not_planned')
        }
        const project = await tx.project.findUniqueOrThrow({
          where: { id: projectId },
          select: { sprintsEnabled: true },
        })
        if (!project.sprintsEnabled) {
          throw new Refusal('sprints_disabled')
        }
        if ((await tx.sprint.count({ where: { projectId, state: 'active' } })) > 0) {
          throw new Refusal('sprint_already_active')
        }
        await tx.sprint.update({
          where: { id },
          data: {
            state: 'active',
            startDate: toDate(body.startDate),
            endDate: toDate(body.endDate),
            startedAt: new Date(),
          },
        })
        const committed = await takeSnapshot(tx, projectId, id, 'start')
        await recordPlanning(tx, actorId, 'sprint.start', 'sprint', id, {
          projectId,
          name: sprint.name,
          issues: committed.issues,
          points: committed.points,
        })
        await this.outbox.write(tx, {
          name: 'sprint.started',
          projectId,
          actor: { kind: 'user', id: actorId },
          sprint: { id, name: sprint.name },
        })

        return (await loadSprintView(tx, projectId, id)) as SprintView
      })
    } catch (error) {
      // Le verrou du projet rend ce cas impossible ; l'index unique partiel le garantit quand même.
      throw isUniqueViolation(error) ? new Refusal('sprint_already_active') : error
    }
  }

  /**
   * Clôt le sprint actif : photo de fin, puis les tickets non terminés vont au backlog (`moveTo` `backlog`) ou dans un
   * sprint planifié du projet ; les tickets terminés restent dans le sprint clos.
   */
  async complete(
    projectId: string,
    actorId: string,
    id: string,
    body: CompleteSprintBody,
  ): Promise<SprintView> {
    return this.outbox.transaction(async (tx) => {
      await lockProject(tx, projectId)
      const sprint = await tx.sprint.findFirst({ where: { id, projectId } })
      if (sprint === null) {
        throw new Refusal('not_found')
      }
      if (sprint.state !== 'active') {
        throw new Refusal('sprint_not_active')
      }
      const destination =
        body.moveTo === 'backlog'
          ? null
          : await tx.sprint.findFirst({
              where: { id: body.moveTo, projectId, state: 'planned' },
              select: { id: true, name: true },
            })
      if (body.moveTo !== 'backlog' && destination === null) {
        throw new Refusal('invalid_destination')
      }
      const closing = await takeSnapshot(tx, projectId, id, 'end')
      await moveTickets(
        tx,
        actorId,
        'sprintId',
        closing.unfinished.map((issueId) => ({ id: issueId, before: { id, name: sprint.name } })),
        destination,
      )
      await tx.sprint.update({ where: { id }, data: { state: 'closed', completedAt: new Date() } })
      await recordPlanning(tx, actorId, 'sprint.complete', 'sprint', id, {
        projectId,
        name: sprint.name,
        issues: closing.issues,
        carriedOver: closing.unfinished.length,
        moveTo: destination?.id ?? 'backlog',
      })
      await this.outbox.write(tx, {
        name: 'sprint.completed',
        projectId,
        actor: { kind: 'user', id: actorId },
        sprint: { id, name: sprint.name },
      })

      return (await loadSprintView(tx, projectId, id)) as SprintView
    })
  }

  /** Supprime un sprint planifié ; ses tickets retournent au backlog. */
  async remove(projectId: string, actorId: string, id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await lockProject(tx, projectId)
      const sprint = await tx.sprint.findFirst({ where: { id, projectId } })
      if (sprint === null) {
        throw new Refusal('not_found')
      }
      if (sprint.state !== 'planned') {
        throw new Refusal('sprint_not_planned')
      }
      const tickets = await tx.issue.findMany({ where: { sprintId: id }, select: { id: true } })
      await moveTickets(
        tx,
        actorId,
        'sprintId',
        tickets.map((ticket) => ({ id: ticket.id, before: { id, name: sprint.name } })),
        null,
      )
      await tx.sprint.delete({ where: { id } })
      await recordPlanning(tx, actorId, 'sprint.delete', 'sprint', id, {
        projectId,
        name: sprint.name,
        released: tickets.length,
      })
    })
  }
}
