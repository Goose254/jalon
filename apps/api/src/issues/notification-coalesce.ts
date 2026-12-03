// -- Imports internes --
import type { NotificationPlan } from '../notifications/notification.types.js'

/**
 * Réduit le plan d'un ticket aux destinataires que l'action en lot n'a pas encore prévenus, et les inscrit dans `seen` :
 * un compte ne reçoit qu'une notification par action, quel que soit le nombre de tickets touchés.
 */
export const coalescePlan = (
  plan: NotificationPlan,
  seen: Set<string> | undefined,
): NotificationPlan => {
  if (seen === undefined) {
    return plan
  }
  const recipients = plan.recipients.filter(({ userId }) => !seen.has(userId))
  recipients.forEach(({ userId }) => seen.add(userId))

  return recipients.length === plan.recipients.length ? plan : { ...plan, recipients }
}
