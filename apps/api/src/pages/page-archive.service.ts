// -- Imports bibliothèques --
import { Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { PageReadRepo } from './page-read.repo.js'
import { PageWriteRepo } from './page-write.repo.js'
import { PageService } from './page.service.js'
import type { ArchivedPage, PageView } from './page.types.js'
import { AttachmentStorage } from '../attachments/attachment-storage.js'
import { AuthzService } from '../authz/authz.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { conflict } from '../authz/conflict.js'
import { DomainEvents } from '../domain-events/domain-events.service.js'

/** Durée pendant laquelle une page archivée reste restaurable. */
export const ARCHIVE_RETENTION_DAYS = 30

const DAY_MS = 24 * 60 * 60 * 1000

/** Archivage, restauration et purge des pages : un sous-arbre s'archive et se restaure d'un bloc. */
@Injectable()
export class PageArchiveService {
  constructor(
    private readonly reads: PageReadRepo,
    private readonly writes: PageWriteRepo,
    private readonly pages: PageService,
    private readonly authz: AuthzService,
    private readonly storage: AttachmentStorage,
    private readonly events: DomainEvents,
  ) {}

  /**
   * Archive la page ; refusée quand elle a des sous-pages vivantes et que `withChildren` n'est pas donné, et quand
   * le sous-arbre garde une page que `callerId` ne lit pas ou ne peut pas supprimer. L'événement ne porte que la
   * page archivée, pas les sous-pages qui partent avec elle.
   */
  async archive(
    callerId: string,
    pageId: string,
    withChildren: boolean,
    actorId: string | null = null,
  ): Promise<{ archivedCount: number }> {
    await this.pages.requireWritable(pageId)
    const result = await this.writes.archive(pageId, withChildren, callerId)
    if (result.kind === 'not_found') {
      throw new NotFoundException()
    }
    if (result.kind === 'has_children') {
      throw conflict('page_has_children')
    }
    if (result.kind === 'protected') {
      throw conflict('page_subtree_protected')
    }
    await this.authz.bumpVersion()
    await this.events.emit({
      name: 'page.archived',
      pageId,
      actor: actorId === null ? null : { kind: 'user', id: actorId },
    })

    return { archivedCount: result.count }
  }

  /** Restaure la page et ce qui a été archivé avec elle. */
  async restore(caller: AuthzCaller, pageId: string): Promise<PageView> {
    const page = await this.reads.findRow(pageId)
    if (page === null) {
      throw new NotFoundException()
    }
    await this.pages.assertSpaceWritable(page.spaceId)
    const result = await this.writes.restore(pageId)
    if (result.kind === 'not_found') {
      throw new NotFoundException()
    }
    if (result.kind === 'not_archived') {
      throw conflict('page_not_archived')
    }
    if (result.kind === 'parent_archived') {
      throw conflict('page_parent_archived')
    }
    await this.authz.bumpVersion()

    return this.pages.get(caller, pageId)
  }

  /** Les pages archivées de l'espace que l'appelant lit, à la racine de ce qui a été archivé ensemble. */
  list(caller: AuthzCaller, spaceId: string): Promise<ArchivedPage[]> {
    return this.reads.archivedRoots(spaceId, caller.userId)
  }

  /** Supprime pour de bon ce qui est archivé depuis plus de trente jours ; renvoie le nombre de pages supprimées. */
  async purgeExpired(now: Date = new Date()): Promise<number> {
    const { count, storageKeys } = await this.writes.purgeArchivedBefore(
      new Date(now.getTime() - ARCHIVE_RETENTION_DAYS * DAY_MS),
    )
    for (const key of storageKeys) {
      await this.storage.remove(key)
    }

    return count
  }
}
