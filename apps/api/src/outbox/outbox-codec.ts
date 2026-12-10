// -- Imports internes --
import type { JsonValue } from '../audit/audit.types.js'
import type { DomainEvent, EventActor } from '../domain-events/domain-event.types.js'

/** Les colonnes d'une ligne de l'outbox, hors celles que la base pose (identifiant, ordre, dates, essais). */
export type EncodedEvent = {
  name: string
  /** `null` pour une page : son projet se lit dans la même transaction par l'écrivain. */
  projectId: string | null
  actorId: string | null
  /** La règle d'automatisation à l'origine du changement ; jamais dans `payload`. */
  originRuleId: string | null
  payload: { [key: string]: JsonValue }
}

/** Le contenu d'un événement sans son nom, son projet, son auteur ni son origine, qui ont leurs colonnes. */
export const encodeEvent = (event: DomainEvent): EncodedEvent => {
  if ('pageId' in event) {
    return {
      name: event.name,
      projectId: null,
      actorId: event.actor?.id ?? null,
      originRuleId: null,
      payload: { pageId: event.pageId },
    }
  }
  const { name, projectId, actor, origin, ...payload } = event

  return {
    name,
    projectId,
    actorId: actor?.id ?? null,
    originRuleId: origin?.ruleId ?? null,
    payload,
  }
}

/** L'inverse de `encodeEvent` ; la forme du JSON est celle que l'écrivain a posée. */
export const decodeEvent = (row: {
  name: string
  projectId: string | null
  actorId: string | null
  originRuleId?: string | null
  payload: unknown
}): DomainEvent => {
  const actor: EventActor | null = row.actorId === null ? null : { kind: 'user', id: row.actorId }
  const payload = row.payload as Record<string, unknown>
  if (row.name.startsWith('page.')) {
    return { name: row.name, pageId: payload['pageId'], actor } as DomainEvent
  }

  return {
    name: row.name,
    projectId: row.projectId,
    actor,
    ...payload,
    ...(row.originRuleId == null ? {} : { origin: { ruleId: row.originRuleId } }),
  } as DomainEvent
}
