// -- Imports internes --
import type { NotificationSource } from './notification.types.js'

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const gitlabSource = (source: unknown, toStatus: unknown): NotificationSource | undefined => {
  if (!isRecord(source) || source['system'] !== 'gitlab' || !isRecord(source['mergeRequest'])) {
    return undefined
  }
  const { iid, title, repository } = source['mergeRequest']

  return typeof toStatus === 'string' &&
    typeof iid === 'number' &&
    typeof title === 'string' &&
    typeof repository === 'string'
    ? { system: 'gitlab', toStatus, mergeRequest: { iid, title, repository } }
    : undefined
}

/** Ce qu'une source d'historique garde pour une notification : la demande de fusion GitLab, sans son adresse. */
export const toNotificationSource = (
  source: unknown,
  toStatus: string,
): NotificationSource | undefined => gitlabSource(source, toStatus)

/** L'élément que nomme une source interne : une règle d'automatisation ou une récurrence. */
const namedOf = (value: unknown): { id: string; name: string } | undefined =>
  isRecord(value) && typeof value['id'] === 'string' && typeof value['name'] === 'string'
    ? { id: value['id'], name: value['name'] }
    : undefined

const namedSource = (stored: Record<string, unknown>): NotificationSource | undefined => {
  if (stored['system'] === 'automation') {
    const rule = namedOf(stored['rule'])

    return rule === undefined ? undefined : { system: 'automation', rule }
  }
  if (stored['system'] === 'recurrence') {
    const recurrence = namedOf(stored['recurrence'])

    return recurrence === undefined ? undefined : { system: 'recurrence', recurrence }
  }

  return undefined
}

/** Relit la source d'une notification enregistrée ; une valeur illisible est ignorée. */
export const readNotificationSource = (stored: unknown): NotificationSource | undefined =>
  isRecord(stored) ? (gitlabSource(stored, stored['toStatus']) ?? namedSource(stored)) : undefined
