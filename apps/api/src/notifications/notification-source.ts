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

const automationSource = (stored: Record<string, unknown>): NotificationSource | undefined => {
  const rule = stored['rule']
  if (stored['system'] !== 'automation' || !isRecord(rule)) {
    return undefined
  }
  const { id, name } = rule

  return typeof id === 'string' && typeof name === 'string'
    ? { system: 'automation', rule: { id, name } }
    : undefined
}

/** Relit la source d'une notification enregistrée ; une valeur illisible est ignorée. */
export const readNotificationSource = (stored: unknown): NotificationSource | undefined =>
  isRecord(stored)
    ? (gitlabSource(stored, stored['toStatus']) ?? automationSource(stored))
    : undefined
