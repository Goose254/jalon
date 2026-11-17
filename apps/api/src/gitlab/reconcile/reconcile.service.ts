// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { conflict } from '../../authz/conflict.js'
import { GitlabClients } from '../connections/gitlab-clients.service.js'
import { EventDispatcher } from '../events/event-dispatcher.service.js'
import { mergeRequestEventOf, tagDateOf, tagEventOf } from '../events/rest-events.js'
import { rethrowGitlab } from '../gitlab-refusal.js'
import { LinkRepo } from '../links/link.repo.js'
import { LinkService } from '../links/link.service.js'
import type { LinkRecord } from '../links/link.types.js'

/** Fenêtre relue quand le lien n'a jamais été réconcilié. */
const FIRST_WINDOW_MS = 7 * 24 * 60 * 60 * 1000
/** Recouvrement de la fenêtre suivante : ce qui change pendant la lecture est relu, les écritures étant idempotentes. */
const OVERLAP_MS = 60 * 1000
const MAX_MERGE_REQUEST_PAGES = 20
const MAX_TAG_PAGES = 5

export type ReconcileResult = { mergeRequests: number; tags: number; since: Date }

/**
 * Réconciliation d'un lien : relit dans GitLab les demandes de fusion modifiées et les étiquettes apparues depuis la
 * date du lien, et les fait passer par les mêmes gestionnaires que les événements d'un webhook. Elle rattrape ce qu'un
 * webhook perdu a laissé passer ; elle n'est pas planifiée.
 */
@Injectable()
export class ReconcileService {
  constructor(
    private readonly links: LinkRepo,
    private readonly linkService: LinkService,
    private readonly clients: GitlabClients,
    private readonly dispatcher: EventDispatcher,
  ) {}

  async reconcile(link: LinkRecord, now: Date = new Date()): Promise<ReconcileResult> {
    if (!link.enabled) {
      throw conflict('link_disabled')
    }
    const since = link.reconciledAt ?? new Date(now.getTime() - FIRST_WINDOW_MS)
    const client = this.clients.forConnection(link.connection)
    let watermark = new Date(now.getTime() - OVERLAP_MS)
    let mergeRequests = 0
    let tags = 0
    try {
      await this.linkService.refreshDisplay(link, await client.project(link.gitlabProjectId))
      for (let page = 1; page <= MAX_MERGE_REQUEST_PAGES; page += 1) {
        const items = await client.mergeRequestsUpdatedSince(link.gitlabProjectId, since, page)
        for (const item of items) {
          await this.dispatcher.handle(link, mergeRequestEventOf(item), now)
          mergeRequests += 1
        }
        if (items.length === 0) {
          break
        }
        if (page === MAX_MERGE_REQUEST_PAGES) {
          // Des pages restent à lire : la prochaine réconciliation reprend où celle-ci s'arrête.
          watermark = items.at(-1)?.updated_at ?? watermark
        }
      }
      tags = await this.recentTags(link, since, now)
    } catch (error) {
      return rethrowGitlab(error)
    }
    await this.links.update(link.id, { reconciledAt: watermark })

    return { mergeRequests, tags, since }
  }

  /** Les étiquettes créées depuis `since`, de la plus récente à la plus ancienne ; rend leur nombre. */
  private async recentTags(link: LinkRecord, since: Date, now: Date): Promise<number> {
    const client = this.clients.forConnection(link.connection)
    let count = 0
    for (let page = 1; page <= MAX_TAG_PAGES; page += 1) {
      const items = await client.tags(link.gitlabProjectId, page)
      for (const tag of items) {
        const date = tagDateOf(tag)
        if (date !== null && date >= since) {
          await this.dispatcher.handle(link, tagEventOf(tag), now)
          count += 1
        }
      }
      const oldest = items.at(-1)
      const oldestDate = oldest === undefined ? null : tagDateOf(oldest)
      if (items.length === 0 || (oldestDate !== null && oldestDate < since)) {
        break
      }
    }

    return count
  }
}
