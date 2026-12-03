// -- Imports bibliothèques --
import { WEBHOOK_EVENTS, type WebhookEvent } from '@jalon/shared'

// -- Imports internes --
import type { EventGroup, EventGroupId } from '@/pages/projects/settings/webhooks/webhooks.types'

/** Groupe de chaque famille d'événements, d'après le préfixe de son nom. */
const GROUP_OF_PREFIX: Readonly<Record<string, EventGroupId>> = {
  issue: 'issues',
  version: 'versions',
  sprint: 'sprints',
  page: 'pages',
}

const GROUP_ORDER: readonly EventGroupId[] = ['issues', 'sprints', 'versions', 'pages']

/** Événements du catalogue partagé, regroupés en tickets, sprints, versions et pages ; un événement d'une famille inconnue est ignoré. */
export const EVENT_GROUPS: readonly EventGroup[] = GROUP_ORDER.map(
  (id: EventGroupId): EventGroup => ({
    id,
    events: WEBHOOK_EVENTS.filter(
      (event: WebhookEvent): boolean => GROUP_OF_PREFIX[event.split('.')[0] ?? ''] === id,
    ),
  }),
)

/** Nombre d'événements montrés en pastilles avant le compteur « + N ». */
export const VISIBLE_EVENT_BADGES: number = 3
