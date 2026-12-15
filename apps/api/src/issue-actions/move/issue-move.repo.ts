// -- Imports bibliothèques --
import { formatIssueKey } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { MovePlan } from './move.types.js'
import { Prisma } from '../../database/generated/client.js'
import type { DomainEvent } from '../../domain-events/domain-event.types.js'
import { claimIssue, readIssue } from '../../issues/issue-claim.repo.js'
import { toChangeData } from '../../issues/issue-data.repo.js'
import { replaceLabels } from '../../issues/issue-labels.repo.js'
import type { ChangeRow, IssueView } from '../../issues/issue.types.js'
import { insertNotifications } from '../../notifications/notification.repo.js'
import type { NotificationPlan } from '../../notifications/notification.types.js'
import { OutboxWriter } from '../../outbox/outbox-writer.repo.js'
import { nextRank } from '../../planning/rank/rank.repo.js'
import { lockProject, nextIssueNumber } from '../../workflow/project-counter.repo.js'

export type MoveWrite = {
  sourceProjectId: string
  version: number
  actorId: string
  plan: MovePlan
  /** Les tickets (le ticket, puis ses sous-tâches) tels qu'ils étaient avant le déplacement. */
  before: readonly IssueView[]
  /** Observateurs à garder : ceux qui lisent le projet de destination. */
  keepWatchers: readonly string[]
  statusNames: ReadonlyMap<string, string>
  typeNames: ReadonlyMap<string, string>
  /** Notifications du déplacement, écrites avec lui (le statut a changé de nom). */
  notification: NotificationPlan
  /** Les événements du déplacement, construits sur les tickets relus ; écrits dans la transaction. */
  events: (moved: readonly IssueView[]) => DomainEvent[]
}

export type MoveResult =
  | { kind: 'moved'; issues: IssueView[]; detached: number }
  | { kind: 'stale' | 'not_found' | 'sprint_closed' | 'version_state' }

/** Interrompt la transaction : rien de ce qu'elle a écrit n'est gardé. */
class Abort extends Error {
  constructor(readonly kind: 'stale' | 'not_found' | 'sprint_closed' | 'version_state') {
    super(kind)
  }
}

/** Déplacement d'un ticket et de ses sous-tâches dans un autre projet, en une transaction. */
@Injectable()
export class IssueMoveRepo {
  constructor(private readonly outbox: OutboxWriter) {}

  async move(input: MoveWrite): Promise<MoveResult> {
    try {
      return await this.write(input)
    } catch (error) {
      if (error instanceof Abort) {
        return { kind: error.kind }
      }
      throw error
    }
  }

  private async write(input: MoveWrite): Promise<MoveResult> {
    const targetId = input.plan.target.id

    return this.outbox.transaction(async (tx): Promise<MoveResult> => {
      // Les deux verrous se prennent dans le même ordre pour deux déplacements en sens inverse.
      for (const id of [input.sourceProjectId, targetId].sort()) {
        await lockProject(tx, id)
      }
      const main = input.before[0] as IssueView
      const state = await tx.issue.findFirst({
        where: { id: main.id, projectId: input.sourceProjectId },
        select: { sprint: { select: { state: true } }, fixVersion: { select: { state: true } } },
      })
      if (state === null) {
        throw new Abort('not_found')
      }
      if (state.sprint?.state === 'closed') {
        throw new Abort('sprint_closed')
      }
      if (state.fixVersion?.state === 'released') {
        throw new Abort('version_state')
      }
      const detached = await this.detachChildren(tx, input, main)
      const ids: string[] = []
      for (const issue of input.before) {
        const planned = input.plan.tickets.find((ticket) => ticket.id === issue.id)
        const typeId = planned?.typeTo as string
        const statusId = planned?.statusTo as string
        const number = await nextIssueNumber(tx, targetId)
        const data: Prisma.IssueUncheckedUpdateManyInput = {
          projectId: targetId,
          number,
          typeId,
          statusId,
          sprintId: null,
          fixVersionId: null,
          rank: await nextRank(tx, targetId),
          custom: (planned?.stored ?? {}) as Prisma.InputJsonObject,
          ...(issue.id === main.id ? { parentId: null } : {}),
        }
        if (issue.id === main.id) {
          const claimed = await claimIssue(tx, input.sourceProjectId, issue.id, input.version, data)
          if (claimed !== 'claimed') {
            throw new Abort(claimed)
          }
        } else {
          await tx.issue.updateMany({
            where: { id: issue.id, projectId: input.sourceProjectId },
            data: { ...data, version: { increment: 1 } },
          })
        }
        await replaceLabels(tx, targetId, issue.id, issue.labels)
        await tx.issueRedirect.create({
          data: { issueId: issue.id, oldProjectId: input.sourceProjectId, oldNumber: issue.number },
        })
        await tx.issueChange.createMany({
          data: this.history(input, issue, number, typeId, statusId).map((row) =>
            toChangeData(issue.id, input.actorId, row),
          ),
        })
        ids.push(issue.id)
      }
      await tx.$executeRaw`UPDATE "issue_search" SET "project_id" = ${targetId}::uuid WHERE "issue_id" = ANY(${ids}::uuid[])`
      await tx.issueWatcher.deleteMany({
        where: { issueId: { in: ids }, userId: { notIn: [...input.keepWatchers] } },
      })
      // Un partage avec un invité vaut pour le projet d'origine : il ne suit pas le ticket.
      await tx.guestShare.updateMany({
        where: { issueId: { in: ids }, revokedAt: null },
        data: { revokedAt: new Date() },
      })
      await insertNotifications(tx, main.id, input.actorId, input.notification)
      const moved: IssueView[] = []
      for (const id of ids) {
        moved.push(await readIssue(tx, id))
      }

      for (const event of input.events(moved)) {
        await this.outbox.write(tx, event)
      }

      return { kind: 'moved', issues: moved, detached }
    })
  }

  /** Les enfants d'un epic qui reste derrière perdent leur parent, avec une ligne d'historique chacun. */
  private async detachChildren(
    tx: Prisma.TransactionClient,
    input: MoveWrite,
    main: IssueView,
  ): Promise<number> {
    const children = await tx.issue.findMany({
      where: { parentId: main.id, type: { isSubtask: false } },
      select: { id: true },
    })
    if (children.length === 0) {
      return 0
    }
    await tx.issue.updateMany({
      where: { id: { in: children.map((child) => child.id) } },
      data: { parentId: null, version: { increment: 1 } },
    })
    const before = { id: main.id, name: main.key }
    await tx.issueChange.createMany({
      data: children.map((child) =>
        toChangeData(child.id, input.actorId, { field: 'parent', before, after: null }),
      ),
    })

    return children.length
  }

  /** L'historique du ticket : le déplacement, puis ce que le déplacement a changé ou vidé. */
  private history(
    input: MoveWrite,
    issue: IssueView,
    number: number,
    typeId: string,
    statusId: string,
  ): ChangeRow[] {
    const planned = input.plan.tickets.find((ticket) => ticket.id === issue.id)
    const key = formatIssueKey(input.plan.target.key, number)
    const rows: ChangeRow[] = [
      {
        field: 'project',
        before: { id: input.sourceProjectId, name: issue.key },
        after: {
          id: input.plan.target.id,
          name: key,
          ...((planned?.dropped.length ?? 0) > 0 ? { dropped: planned?.dropped ?? [] } : {}),
        },
      },
    ]
    const typeName = input.typeNames.get(typeId) ?? ''
    if (typeName !== issue.type.name) {
      rows.push({
        field: 'type',
        before: { id: issue.type.id, name: issue.type.name },
        after: { id: typeId, name: typeName },
      })
    }
    const statusName = input.statusNames.get(statusId) ?? ''
    if (statusName !== issue.status.name) {
      rows.push({
        field: 'status',
        before: { id: issue.status.id, name: issue.status.name },
        after: { id: statusId, name: statusName },
      })
    }
    if (issue.sprint !== null) {
      rows.push({
        field: 'sprint',
        before: { id: issue.sprint.id, name: issue.sprint.name },
        after: null,
      })
    }
    if (issue.fixVersion !== null) {
      rows.push({
        field: 'fixVersion',
        before: { id: issue.fixVersion.id, name: issue.fixVersion.name },
        after: null,
      })
    }
    if (issue.parent !== null && issue.id === input.before[0]?.id) {
      rows.push({
        field: 'parent',
        before: { id: issue.parent.id, name: issue.parent.key },
        after: null,
      })
    }

    return rows
  }
}
