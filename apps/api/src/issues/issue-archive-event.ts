// -- Imports internes --
import type { EventActor } from '../domain-events/domain-event.types.js'
import { toIssueEventData } from '../domain-events/issue-event-data.js'
import type { IssueEventBuilder } from '../outbox/outbox.types.js'

/**
 * `issue.updated` sur le champ `archived`, pour un archivage ou une restauration, à la main, en lot ou automatique.
 * `actor` vaut `null` pour l'archivage automatique.
 */
export const archivedEvent =
  (projectId: string, actor: EventActor | null): IssueEventBuilder =>
  (issue) => ({
    name: 'issue.updated',
    projectId,
    actor,
    issue: toIssueEventData(issue),
    changedFields: ['archived'],
  })
