// -- Imports bibliothèques --
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { PageRelationRepo } from './page-relation.repo.js'
import type { PageRelationView, RelationTarget } from './page-relation.types.js'
import { AuthzService } from '../authz/authz.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { conflict } from '../authz/conflict.js'
import { PageService } from '../pages/page.service.js'
import { ReferenceRepo } from '../references/reference.repo.js'

/**
 * Liens explicites entre pages, dossiers et tickets. L'appelant n'en voit et n'en change que ce dont il lit l'autre
 * bout : le reste répond comme un lien inconnu, sans rien dire d'une page ou d'un ticket caché.
 */
@Injectable()
export class PageRelationService {
  constructor(
    private readonly repo: PageRelationRepo,
    private readonly refs: ReferenceRepo,
    private readonly pages: PageService,
    private readonly authz: AuthzService,
  ) {}

  /** Les liens de la page (que l'appelant lit déjà) dont l'autre bout est lisible. */
  async list(caller: AuthzCaller, pageId: string): Promise<PageRelationView[]> {
    await this.pages.requireLive(pageId)

    return this.repo.list(
      pageId,
      await this.authz.readableSpaceScope(caller),
      await this.authz.readableProjectIds(caller),
      caller.userId,
    )
  }

  /** Lie la page (que l'appelant édite) à une page, un dossier ou un ticket qu'il lit ; une cible cachée répond 404. */
  async add(
    caller: AuthzCaller,
    pageId: string,
    target: RelationTarget,
    note: string,
  ): Promise<PageRelationView> {
    await this.pages.requireWritable(pageId)
    const scope = await this.authz.readableSpaceScope(caller)
    const projectIds = await this.authz.readableProjectIds(caller)
    if (target.kind === 'page' && target.id === pageId) {
      throw new BadRequestException('Une page ne se lie pas à elle-même.')
    }
    const ends = await this.resolveTarget(target, scope, projectIds, caller.userId)
    const result = await this.repo.add(pageId, ends, note, caller.userId)
    if (result.kind === 'exists') {
      throw conflict('relation_exists')
    }
    const created = (await this.repo.list(pageId, scope, projectIds, caller.userId)).find(
      (view) => view.id === result.id,
    )
    if (created === undefined) {
      throw new NotFoundException()
    }

    return created
  }

  /** Retire un lien de la page (que l'appelant édite) dont il lit l'autre bout. */
  async remove(caller: AuthzCaller, pageId: string, relationId: string): Promise<void> {
    await this.pages.requireWritable(pageId)
    const found = await this.repo.findReadable(
      relationId,
      pageId,
      await this.authz.readableSpaceScope(caller),
      await this.authz.readableProjectIds(caller),
      caller.userId,
    )
    if (found === null) {
      throw new NotFoundException()
    }
    await this.repo.remove(found.id)
  }

  private async resolveTarget(
    target: RelationTarget,
    scope: Parameters<PageRelationRepo['pageReadable']>[1],
    projectIds: string[],
    userId: string,
  ): Promise<{ pageId: string } | { issueId: string }> {
    if (target.kind === 'page') {
      if (!(await this.repo.pageReadable(target.id, scope, userId))) {
        throw new NotFoundException()
      }

      return { pageId: target.id }
    }
    const [issue] = await this.refs.resolveIssues([], [target.key], projectIds)
    if (issue === undefined) {
      throw new NotFoundException()
    }

    return { issueId: issue.id }
  }
}
