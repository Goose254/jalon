// -- Imports bibliothèques --
import { Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { PageReadRepo } from './page-read.repo.js'
import { PageWriteRepo } from './page-write.repo.js'
import { PageService } from './page.service.js'
import type { ArchivedPage, PageView } from './page.types.js'
import { AuthzService } from '../authz/authz.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { conflict } from '../authz/conflict.js'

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
  ) {}

  /** Archive la page ; refusée quand elle a des sous-pages vivantes et que `withChildren` n'est pas donné. */
  async archive(pageId: string, withChildren: boolean): Promise<{ archivedCount: number }> {
    await this.pages.requireLive(pageId)
    const result = await this.writes.archive(pageId, withChildren)
    if (result.kind === 'not_found') {
      throw new NotFoundException()
    }
    if (result.kind === 'has_children') {
      throw conflict('page_has_children')
    }
    await this.authz.bumpVersion()

    return { archivedCount: result.count }
  }

  /** Restaure la page et ce qui a été archivé avec elle. */
  async restore(caller: AuthzCaller, pageId: string): Promise<PageView> {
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
  purgeExpired(now: Date = new Date()): Promise<number> {
    return this.writes.purgeArchivedBefore(
      new Date(now.getTime() - ARCHIVE_RETENTION_DAYS * DAY_MS),
    )
  }
}
