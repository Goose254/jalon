// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { EventContext, GitlabEvent } from './event-types.js'
import { MergeRequestHandler } from './merge-request.handler.js'
import { PipelineHandler } from './pipeline.handler.js'
import { PushHandler } from './push.handler.js'
import { ReleaseHandler } from './release.handler.js'
import { parseWebhook } from './webhook-schemas.js'
import type { LinkRecord } from '../links/link.types.js'

/** Ce que le dispatcheur fait d'un événement. */
export type DispatchOutcome = 'handled' | 'ignored'

/**
 * Le point d'entrée commun des événements, qu'ils viennent de la file (une charge de webhook) ou de la réconciliation
 * (des événements normalisés depuis l'API) : les mêmes gestionnaires les traitent.
 */
@Injectable()
export class EventDispatcher {
  constructor(
    private readonly push: PushHandler,
    private readonly mergeRequests: MergeRequestHandler,
    private readonly pipelines: PipelineHandler,
    private readonly releases: ReleaseHandler,
  ) {}

  /** Traite une charge de webhook stockée. Une charge d'un autre projet GitLab que celui du lien est ignorée. */
  async handlePayload(
    link: LinkRecord,
    kind: string,
    payload: unknown,
    at: Date,
  ): Promise<DispatchOutcome> {
    const parsed = parseWebhook(kind, payload)
    if (parsed === null || parsed.gitlabProjectId !== link.gitlabProjectId) {
      return 'ignored'
    }
    await this.handle(link, parsed.event, at)

    return 'handled'
  }

  async handle(link: LinkRecord, event: GitlabEvent, at: Date): Promise<void> {
    const context: EventContext = {
      link,
      projectKey: link.projectKey,
      origin: new URL(link.connection.baseUrl).origin,
      at,
    }
    switch (event.kind) {
      case 'push':
        return this.push.handle(context, event)
      case 'merge_request':
        return this.mergeRequests.handle(context, event)
      case 'pipeline':
        return this.pipelines.handle(context, event)
      case 'release':
        return this.releases.handleRelease(context, event)
      case 'tag':
        return this.releases.handleTag(context, event)
    }
  }
}
