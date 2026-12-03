// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { loadSprintView } from './sprint-view.repo.js'
import type { SprintView } from './sprint.types.js'
import { PrismaService } from '../../database/prisma.service.js'
import { followParent } from '../../issues/issue-subtask.repo.js'
import { lockProject } from '../../workflow/project-counter.repo.js'
import { Refusal } from '../shared/refusal.js'
import { moveTickets } from '../shared/ticket-history.repo.js'

/** Entrée et sortie des tickets d'un sprint, plusieurs à la fois, avec une ligne d'historique par ticket changé. */
@Injectable()
export class SprintMembersRepo {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Met ces tickets dans le sprint (planifié ou actif) : des tickets du projet, jamais des epics, et aucun ne vient
   * d'un sprint clos. Un ticket d'un autre sprint change de sprint.
   */
  async add(
    projectId: string,
    actorId: string,
    id: string,
    issueIds: readonly string[],
  ): Promise<SprintView> {
    return this.prisma.$transaction(async (tx) => {
      await lockProject(tx, projectId)
      const sprint = await tx.sprint.findFirst({
        where: { id, projectId },
        select: {
          id: true,
          name: true,
          state: true,
          project: { select: { sprintsEnabled: true } },
        },
      })
      if (sprint === null) {
        throw new Refusal('not_found')
      }
      if (!sprint.project.sprintsEnabled) {
        throw new Refusal('sprints_disabled')
      }
      if (sprint.state === 'closed') {
        throw new Refusal('sprint_closed')
      }
      const wanted = [...new Set(issueIds)]
      const issues = await tx.issue.findMany({
        where: { id: { in: wanted }, projectId },
        select: {
          id: true,
          sprint: { select: { id: true, name: true, state: true } },
          type: { select: { isEpic: true } },
        },
      })
      if (issues.length !== wanted.length) {
        throw new Refusal('invalid')
      }
      if (issues.some((issue) => issue.type.isEpic)) {
        throw new Refusal('epic_in_sprint')
      }
      if (issues.some((issue) => issue.sprint?.state === 'closed')) {
        throw new Refusal('sprint_closed')
      }
      const moving = issues.filter((issue) => issue.sprint?.id !== id)
      await moveTickets(
        tx,
        actorId,
        'sprintId',
        moving.map((issue) => ({
          id: issue.id,
          before: issue.sprint === null ? null : { id: issue.sprint.id, name: issue.sprint.name },
        })),
        { id: sprint.id, name: sprint.name },
      )
      for (const issue of moving) {
        await followParent(
          tx,
          projectId,
          issue.id,
          { sprintId: issue.sprint?.id ?? null, fixVersionId: null },
          { sprintId: id },
          actorId,
        )
      }

      return (await loadSprintView(tx, projectId, id)) as SprintView
    })
  }

  /** Remet ces tickets au backlog : ils sont tous dans ce sprint, qui n'est pas clos. */
  async remove(
    projectId: string,
    actorId: string,
    id: string,
    issueIds: readonly string[],
  ): Promise<SprintView> {
    return this.prisma.$transaction(async (tx) => {
      await lockProject(tx, projectId)
      const sprint = await tx.sprint.findFirst({
        where: { id, projectId },
        select: { id: true, name: true, state: true },
      })
      if (sprint === null) {
        throw new Refusal('not_found')
      }
      if (sprint.state === 'closed') {
        throw new Refusal('sprint_closed')
      }
      const wanted = [...new Set(issueIds)]
      const issues = await tx.issue.findMany({
        where: { id: { in: wanted }, projectId, sprintId: id },
        select: { id: true },
      })
      if (issues.length !== wanted.length) {
        throw new Refusal('invalid')
      }
      await moveTickets(
        tx,
        actorId,
        'sprintId',
        issues.map((issue) => ({ id: issue.id, before: { id: sprint.id, name: sprint.name } })),
        null,
      )
      for (const issue of issues) {
        await followParent(
          tx,
          projectId,
          issue.id,
          { sprintId: id, fixVersionId: null },
          { sprintId: null },
          actorId,
        )
      }

      return (await loadSprintView(tx, projectId, id)) as SprintView
    })
  }
}
