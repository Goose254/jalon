// -- Imports bibliothèques --
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { unreadablePages } from './page-move-restrictions.js'
import { PageMoveRepo } from './page-move.repo.js'
import type { MovedRestrictions } from './page-move.repo.js'
import { PageOrphanRepo } from './page-orphan.repo.js'
import { PageReadRepo } from './page-read.repo.js'
import { PageService } from './page.service.js'
import type { PagePlacement, PageView } from './page.types.js'
import { AuditService } from '../audit/audit.service.js'
import { AuthzService } from '../authz/authz.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { conflictWith, conflict } from '../authz/conflict.js'

export type MoveInput = {
  parentId: string | null
  /** L'espace de destination ; absent ou égal à celui de la page, le déplacement reste dans l'espace. */
  spaceId?: string
  placement: PagePlacement
  releaseInherited: boolean
}

/**
 * Déplacement d'une page. Sous un parent, l'appelant doit le lire et pouvoir y ajouter ; un déplacement qui
 * retirerait des restrictions héritées est refusé tant que l'appelant, qui doit alors pouvoir restreindre la page, ne
 * l'a pas accepté. Vers un autre espace, l'appelant doit pouvoir y créer et supprimer la page dans le sien, aucune page
 * du sous-arbre ne doit lui être cachée ou protégée, et les restrictions propres du sous-arbre, qui le suivent, doivent
 * encore lister quelqu'un qui lit l'espace de destination.
 */
@Injectable()
export class PageMoveService {
  constructor(
    private readonly moves: PageMoveRepo,
    private readonly pages: PageService,
    private readonly reads: PageReadRepo,
    private readonly orphans: PageOrphanRepo,
    private readonly authz: AuthzService,
    private readonly audit: AuditService,
  ) {}

  async move(caller: AuthzCaller, pageId: string, input: MoveInput): Promise<PageView> {
    const page = await this.pages.requireWritable(pageId)
    const spaceId = input.spaceId ?? page.spaceId
    const crossing = spaceId !== page.spaceId
    if (crossing) {
      await this.pages.assertCanCreateIn(caller, spaceId, input.parentId)
      await this.pages.assertSpaceWritable(spaceId)
      await this.pages.assertOn(caller, 'page.delete', pageId)
    } else if (input.parentId !== null) {
      await this.pages.assertOn(caller, 'page.create', input.parentId)
      await this.pages.requireLive(input.parentId)
    }
    await this.pages.assertAnchorVisible(caller, input.placement)
    if (input.releaseInherited) {
      await this.pages.assertOn(caller, 'page.restrict', pageId)
    }
    const result = await this.moves.move(pageId, {
      spaceId,
      callerId: caller.userId,
      ...(crossing ? { validateRestrictions: await this.restrictionCheck(spaceId) } : {}),
      parentId: input.parentId,
      placement: input.placement,
      releaseInherited: input.releaseInherited,
    })
    switch (result.kind) {
      case 'not_found':
        throw new NotFoundException()
      case 'invalid':
        throw new BadRequestException('Requête invalide.')
      case 'cycle':
        throw conflict('page_cycle')
      case 'restriction_lost':
        throw conflictWith('page_restriction_lost', { kinds: result.kinds })
      case 'protected':
        throw conflict('page_subtree_protected')
      case 'restriction_unreadable':
        throw conflictWith('page_restriction_unreadable', { pageIds: result.pageIds })
      case 'moved':
        await this.authz.bumpVersion()
        for (const kind of result.released) {
          await this.audit.record({
            actorId: caller.userId,
            action: 'page.unrestrict',
            targetType: 'page',
            targetId: pageId,
            data: { kind, via: 'move' },
          })
        }
        if (crossing) {
          await this.audit.record({
            actorId: caller.userId,
            action: 'page.move_space',
            targetType: 'page',
            targetId: pageId,
            data: { fromSpaceId: page.spaceId, toSpaceId: spaceId },
          })
        }

        return this.pages.get(caller, pageId)
    }
  }

  /**
   * Le contrôle des restrictions propres d'un sous-arbre qui change d'espace : pour chaque liste, un compte actif qui
   * y figure (groupes développés, sur toutes les listes qui pèseront sur la page) doit lire l'espace de destination.
   */
  private async restrictionCheck(
    spaceId: string,
  ): Promise<(rows: MovedRestrictions[]) => Promise<string[]>> {
    const projectId = await this.reads.projectIdOf(spaceId)
    const scopes = new Map<string, boolean>()
    const reads = async (userId: string): Promise<boolean> => {
      const known = scopes.get(userId)
      if (known !== undefined) {
        return known
      }
      const scope = await this.authz.readableSpaceScope({ userId })
      const allowed =
        scope.spaceIds.includes(spaceId) ||
        (projectId !== null && scope.projectIds.includes(projectId))
      scopes.set(userId, allowed)

      return allowed
    }

    return async (rows) => {
      const ids = [...new Set(rows.flatMap((row) => [...row.view, ...row.edit]))]
      const [view, edit] = await Promise.all([
        this.orphans.viewLists(ids, 'view'),
        this.orphans.viewLists(ids, 'edit'),
      ])

      return unreadablePages(rows, view, edit, reads)
    }
  }
}
