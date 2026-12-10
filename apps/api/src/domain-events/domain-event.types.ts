// -- Imports bibliothèques --
import type { IssuePriority, IssueStatusCategory } from '@jalon/shared'

/** Qui a fait le changement : un compte, ou `null` pour un changement automatique (une règle, un import). */
export type EventActor = { kind: 'user'; id: string }

/** Référence d'un ticket : de quoi le retrouver, sans son contenu. */
export type IssueRef = { id: string; key: string; number: number }

/** Ce que les écouteurs savent d'un ticket au moment du changement. */
export type IssueEventData = IssueRef & {
  title: string
  status: { id: string; name: string; category: IssueStatusCategory }
  type: { id: string; name: string }
  priority: IssuePriority
  assignee: { id: string; displayName: string } | null
}

/**
 * La règle d'automatisation qui a fait le changement. Interne : elle suit l'événement dans l'outbox pour qu'un
 * changement fait par une règle n'en déclenche pas d'autre, et n'entre jamais dans la charge d'un webhook.
 */
export type EventOrigin = { ruleId: string }

type Base = { projectId: string; actor: EventActor | null; origin?: EventOrigin }

/**
 * Un changement fait dans l'application ; il s'écrit dans l'outbox, dans la transaction du changement. Les pages ne
 * portent que leur identifiant : le projet de la page, sa visibilité et son titre se lisent chez l'écouteur, au plus
 * près de l'envoi.
 */
export type DomainEvent =
  | (Base & {
      name: 'issue.created' | 'issue.transitioned' | 'issue.deleted'
      issue: IssueEventData
    })
  | (Base & { name: 'issue.updated'; issue: IssueEventData; changedFields: string[] })
  | (Base & { name: 'issue.commented'; issue: IssueRef; commentId: string })
  | (Base & {
      name: 'version.released'
      version: { id: string; name: string; releasedAt: string | null }
    })
  | (Base & {
      name: 'sprint.started' | 'sprint.completed'
      sprint: { id: string; name: string }
    })
  | {
      name: 'page.created' | 'page.updated' | 'page.archived'
      pageId: string
      actor: EventActor | null
    }

export type DomainEventListener = (event: DomainEvent) => Promise<void>
