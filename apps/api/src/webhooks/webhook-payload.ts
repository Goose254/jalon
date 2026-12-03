/*
 * La charge d'un webhook : une forme petite et stable, versionnée par l'en-tête `Jalon-Webhook-Version`. Elle porte des
 * identifiants, des clés et des noms ; jamais un secret, un jeton, une adresse de courriel ni un corps de contenu.
 */

// -- Imports bibliothèques --
import type { WebhookEvent } from '@jalon/shared'

// -- Imports internes --
import type { ActorInfo, PageInfo } from './webhook-context.repo.js'
import type { JsonValue } from '../audit/audit.types.js'
import type { DomainEvent, EventActor } from '../domain-events/domain-event.types.js'

export type PayloadActor = {
  kind: 'user' | 'service_account'
  id: string
  displayName: string
} | null

/** La charge sans l'identifiant de livraison, qui est celui de la ligne et se pose à l'envoi. */
export type StoredPayload = {
  event: string
  occurredAt: string
  project: { id: string; key: string }
  actor: PayloadActor
  data: { [key: string]: JsonValue }
}

export type EventSubject = { subjectId: string; data: { [key: string]: JsonValue } }

/** Le corps envoyé : les clés dans l'ordre documenté, `id` étant l'identifiant de la livraison. */
export const bodyOf = (id: string, stored: StoredPayload): string =>
  JSON.stringify({
    id,
    event: stored.event,
    occurredAt: stored.occurredAt,
    project: stored.project,
    actor: stored.actor,
    data: stored.data,
  })

export const toActor = (actor: EventActor | null, info: ActorInfo | null): PayloadActor =>
  actor === null || info === null
    ? null
    : { kind: info.kind, id: actor.id, displayName: info.displayName }

/** La ressource d'un événement de ticket, de version ou de sprint et ses données ; les pages passent par `pageSubject`. */
export const subjectOf = (event: Exclude<DomainEvent, { pageId: string }>): EventSubject => {
  switch (event.name) {
    case 'issue.commented':
      return {
        subjectId: event.issue.id,
        data: { issue: { ...event.issue }, commentId: event.commentId },
      }
    case 'version.released':
      return { subjectId: event.version.id, data: { ...event.version } }
    case 'sprint.started':
    case 'sprint.completed':
      return { subjectId: event.sprint.id, data: { ...event.sprint } }
    case 'issue.updated':
      return {
        subjectId: event.issue.id,
        data: { ...event.issue, changedFields: [...event.changedFields] },
      }
    default:
      return { subjectId: event.issue.id, data: { ...event.issue } }
  }
}

export const pageSubject = (page: PageInfo): EventSubject => ({
  subjectId: page.id,
  data: { id: page.id, title: page.title, spaceKey: page.spaceKey },
})

/** Les événements de page : leur source est la base de connaissances d'un projet. */
export const isPageEvent = (event: string): boolean => event.startsWith('page.')

export const asWebhookEvent = (name: DomainEvent['name']): WebhookEvent => name
