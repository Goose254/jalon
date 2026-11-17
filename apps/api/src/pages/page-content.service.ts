// -- Imports bibliothèques --
import type { PageDocument } from '@jalon/editor'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { PageReadRepo } from './page-read.repo.js'
import { PageService } from './page.service.js'
import type { PageView } from './page.types.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { conflict } from '../authz/conflict.js'
import { PageContentWriter } from '../collab/page-content-writer.js'

/** Écriture du contenu d'une page par l'API REST : elle passe, comme l'édition du navigateur, par le document collaboratif. */
@Injectable()
export class PageContentService {
  constructor(
    private readonly pages: PageService,
    private readonly reads: PageReadRepo,
    private readonly writer: PageContentWriter,
  ) {}

  /**
   * Remplace le contenu. Une page archivée répond comme une page inconnue, un espace archivé refuse (409) ; avec
   * `baseUpdatedAt`, une page modifiée depuis cette date refuse aussi (409). Rend la page telle qu'elle est ensuite.
   */
  async write(
    caller: AuthzCaller,
    pageId: string,
    content: PageDocument,
    baseUpdatedAt: string | undefined,
  ): Promise<PageView> {
    const page = await this.pages.requireLive(pageId)
    if (await this.reads.spaceArchived(page.spaceId)) {
      throw conflict('space_archived')
    }
    if (
      baseUpdatedAt !== undefined &&
      new Date(baseUpdatedAt).getTime() !== page.updatedAt.getTime()
    ) {
      throw conflict('page_stale')
    }
    await this.writer.applyContent(pageId, caller, content)

    return this.pages.get(caller, pageId)
  }
}
