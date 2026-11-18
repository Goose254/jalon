// -- Imports bibliothèques --
import { Injectable, NotFoundException } from '@nestjs/common'
import type { OnModuleInit } from '@nestjs/common'

// -- Imports internes --
import { PageOrphanRepo } from './page-orphan.repo.js'
import type { OrphanRow, RestrictedPage } from './page-orphan.repo.js'
import { PageRestrictionRepo } from './page-restriction.repo.js'
import type { ReadableScope } from './page-sql.repo.js'
import { AuditService } from '../audit/audit.service.js'
import { AuthzService } from '../authz/authz.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'

/**
 * Pages à restriction de lecture que plus aucun compte actif ne peut lire. Retirer un accès ne se refuse jamais à cause
 * d'une page : la page est signalée, et un administrateur de l'instance peut lever la restriction, avec un motif
 * audité.
 */
@Injectable()
export class PageOrphanService implements OnModuleInit {
  private queue: Promise<void> = Promise.resolve()

  constructor(
    private readonly orphans: PageOrphanRepo,
    private readonly restrictions: PageRestrictionRepo,
    private readonly authz: AuthzService,
    private readonly audit: AuditService,
  ) {}

  onModuleInit(): void {
    this.authz.onAccessChanged(() => this.rescan())
  }

  /** Les pages orphelines, sans titre ni contenu. */
  list(): Promise<OrphanRow[]> {
    return this.orphans.list()
  }

  /** Lève la restriction de lecture propre de la page orpheline ; une page qui ne l'est pas répond 404. */
  async unrestrict(caller: AuthzCaller, pageId: string, reason: string): Promise<void> {
    if (!(await this.orphans.isOrphan(pageId))) {
      throw new NotFoundException()
    }
    await this.restrictions.clear(pageId, 'view')
    await this.authz.bumpVersion()
    await this.audit.record({
      actorId: caller.userId,
      action: 'page.unrestrict',
      targetType: 'page',
      targetId: pageId,
      data: { kind: 'view', via: 'orphan', reason },
    })
  }

  /** Recalcule les signalements ; les passes se suivent, jamais en parallèle. */
  rescan(): Promise<void> {
    const run = this.queue.then(() => this.scan())
    // Une passe qui échoue ne bloque pas les suivantes ; l'appelant de cette passe voit l'erreur.
    this.queue = run.catch(() => undefined)

    return run
  }

  private async scan(): Promise<void> {
    const [pages, current] = await Promise.all([
      this.orphans.restrictedPages(),
      this.orphans.current(),
    ])
    if (pages.length === 0 && current.size === 0) {
      return
    }
    const lists = await this.orphans.viewLists([
      ...new Set(pages.flatMap((page) => page.restrictors)),
    ])
    const scopes = new Map<string, ReadableScope>()
    const orphaned: string[] = []
    for (const page of pages) {
      if (!(await this.hasReader(page, lists, scopes))) {
        orphaned.push(page.id)
      }
    }
    await this.orphans.apply(
      orphaned.filter((id) => !current.has(id)),
      [...current.keys()].filter((id) => !orphaned.includes(id)),
    )
  }

  /** Vrai quand un compte actif figure sur toutes les listes qui pèsent sur la page et lit son espace. */
  private async hasReader(
    page: RestrictedPage,
    lists: ReadonlyMap<string, ReadonlySet<string>>,
    scopes: Map<string, ReadableScope>,
  ): Promise<boolean> {
    const [first, ...rest] = page.restrictors.map((id) => lists.get(id) ?? new Set<string>())
    const candidates = [...(first ?? [])].filter((userId) => rest.every((list) => list.has(userId)))
    for (const userId of candidates) {
      let scope = scopes.get(userId)
      if (scope === undefined) {
        scope = await this.authz.readableSpaceScope({ userId })
        scopes.set(userId, scope)
      }
      if (
        scope.spaceIds.includes(page.spaceId) ||
        (page.projectId !== null && scope.projectIds.includes(page.projectId))
      ) {
        return true
      }
    }

    return false
  }
}
