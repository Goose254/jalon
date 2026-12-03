// -- Imports bibliothèques --
import { formatIssueKey } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { toChangeData } from './issue-data.repo.js'
import type { DomainEvent } from '../domain-events/domain-event.types.js'
import { OutboxWriter } from '../outbox/outbox-writer.repo.js'
import { lockProject } from '../workflow/project-counter.repo.js'

/** Suppression d'un ticket : une transaction sous le verrou du projet, qui écrit aussi l'événement de suppression. */
@Injectable()
export class IssueRemoveRepo {
  constructor(private readonly outbox: OutboxWriter) {}

  /**
   * Supprime le ticket ; ses enfants perdent leur parent, avec une ligne d'historique chacun. Rend les clés de
   * stockage de ses pièces jointes, à effacer par l'appelant une fois la transaction validée, ou `null` quand le
   * ticket n'existe pas, ou `'has_subtasks'` quand il a des sous-tâches, que la suppression ne laisse jamais sans parent.
   */
  async remove(
    projectId: string,
    id: string,
    actorId: string,
    event: DomainEvent,
  ): Promise<string[] | null | 'has_subtasks'> {
    return this.outbox.transaction(async (tx) => {
      await lockProject(tx, projectId)
      const issue = await tx.issue.findFirst({
        where: { id, projectId },
        select: {
          number: true,
          project: { select: { key: true } },
          children: { select: { id: true, type: { select: { isSubtask: true } } } },
        },
      })
      if (issue === null) {
        return null
      }
      if (issue.children.some((child) => child.type.isSubtask)) {
        return 'has_subtasks'
      }
      const files = await tx.issueAttachment.findMany({
        where: { issueId: id },
        select: { storageKey: true },
      })
      const children = issue.children.map((child) => child.id)
      if (children.length > 0) {
        const before = { id, name: formatIssueKey(issue.project.key, issue.number) }
        await tx.issue.updateMany({
          where: { id: { in: children } },
          data: { parentId: null, version: { increment: 1 } },
        })
        await tx.issueChange.createMany({
          data: children.map((childId) =>
            toChangeData(childId, actorId, { field: 'parent', before, after: null }),
          ),
        })
      }
      await tx.issue.delete({ where: { id } })
      await this.outbox.write(tx, event)

      return files.map((file) => file.storageKey)
    })
  }
}
