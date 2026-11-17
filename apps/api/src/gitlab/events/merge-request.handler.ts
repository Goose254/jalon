// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { EventContext, MergeRequestEvent } from './event-types.js'
import { issueNumbersIn } from './issue-keys.js'
import { AutomationRunner } from '../automations/automation-runner.service.js'
import { onOrigin } from '../client/origin.js'
import { DevelopmentWriteRepo } from '../development/development-write.repo.js'

/**
 * Une demande de fusion : son état est gardé pour les tickets que son titre, sa description ou sa branche citent, puis
 * les règles d'automatisation s'appliquent. Un événement périmé, ou causé par le robot de la connexion, n'en déclenche
 * aucune.
 */
@Injectable()
export class MergeRequestHandler {
  constructor(
    private readonly writes: DevelopmentWriteRepo,
    private readonly automations: AutomationRunner,
  ) {}

  async handle(context: EventContext, event: MergeRequestEvent): Promise<void> {
    const { link, projectKey, origin } = context
    const numbers = issueNumbersIn([event.title, event.description, event.sourceBranch], projectKey)
    const applied = await this.writes.upsertMergeRequest(link.id, {
      iid: event.iid,
      title: event.title,
      state: event.state,
      sourceBranch: event.sourceBranch,
      targetBranch: event.targetBranch,
      url: onOrigin(event.url, origin),
      issueNumbers: numbers,
      mergedAt: event.mergedAt,
      updatedAt: event.updatedAt,
    })
    if (!applied || numbers.length === 0 || event.actorId === link.connection.botUserId) {
      return
    }
    await this.automations.run(context, event, numbers)
  }
}
