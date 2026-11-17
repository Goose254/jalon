// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { EventContext, ReleaseEvent, TagEvent } from './event-types.js'
import { issueNumbersIn } from './issue-keys.js'
import { onOrigin } from '../client/origin.js'
import { DevelopmentWriteRepo } from '../development/development-write.repo.js'
import { ReleaseSyncService } from '../release/release-sync.service.js'

/** Publications et étiquettes : la publication est gardée pour les tickets qu'elle cite, et peut livrer une version. */
@Injectable()
export class ReleaseHandler {
  constructor(
    private readonly writes: DevelopmentWriteRepo,
    private readonly sync: ReleaseSyncService,
  ) {}

  async handleRelease(context: EventContext, event: ReleaseEvent): Promise<void> {
    await this.writes.upsertRelease(context.link.id, {
      tagName: event.tag,
      name: event.name,
      url: onOrigin(event.url, context.origin),
      releasedAt: event.releasedAt,
      issueNumbers: issueNumbersIn([event.name, event.description], context.projectKey),
      deleted: event.deleted,
      at: context.at,
    })
    if (!event.deleted) {
      await this.sync.fromGitlab(context, event.tag, event.releasedAt)
    }
  }

  async handleTag(context: EventContext, event: TagEvent): Promise<void> {
    if (!event.deleted) {
      await this.sync.fromGitlab(context, event.tag, event.releasedAt)
    }
  }
}
