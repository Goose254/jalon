// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { EventContext, PipelineEvent } from './event-types.js'
import { onOrigin } from '../client/origin.js'
import { DevelopmentWriteRepo } from '../development/development-write.repo.js'

/** Un pipeline : son dernier état est gardé ; l'affichage le rattache à la branche ou à la demande de fusion. */
@Injectable()
export class PipelineHandler {
  constructor(private readonly writes: DevelopmentWriteRepo) {}

  async handle(context: EventContext, event: PipelineEvent): Promise<void> {
    await this.writes.upsertPipeline(context.link.id, {
      pipelineId: event.id,
      ref: event.ref,
      sha: event.sha,
      status: event.status,
      tag: event.tag,
      mergeRequestIid: event.mergeRequestIid,
      url: onOrigin(event.url, context.origin),
      at: event.at,
    })
  }
}
