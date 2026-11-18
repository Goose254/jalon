// -- Imports bibliothèques --
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { PageMoveRepo } from './page-move.repo.js'
import { PageService } from './page.service.js'
import type { PagePlacement, PageView } from './page.types.js'
import { AuditService } from '../audit/audit.service.js'
import { AuthzService } from '../authz/authz.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { conflictWith, conflict } from '../authz/conflict.js'

export type MoveInput = {
  parentId: string | null
  placement: PagePlacement
  releaseInherited: boolean
}

/**
 * Déplacement d'une page dans son espace. Sous un parent, l'appelant doit le lire et pouvoir y ajouter ; un
 * déplacement qui retirerait des restrictions héritées est refusé tant que l'appelant, qui doit alors pouvoir
 * restreindre la page, ne l'a pas accepté.
 */
@Injectable()
export class PageMoveService {
  constructor(
    private readonly moves: PageMoveRepo,
    private readonly pages: PageService,
    private readonly authz: AuthzService,
    private readonly audit: AuditService,
  ) {}

  async move(caller: AuthzCaller, pageId: string, input: MoveInput): Promise<PageView> {
    await this.pages.requireWritable(pageId)
    if (input.parentId !== null) {
      await this.pages.assertOn(caller, 'page.create', input.parentId)
      await this.pages.requireLive(input.parentId)
    }
    await this.pages.assertAnchorVisible(caller, input.placement)
    if (input.releaseInherited) {
      await this.pages.assertOn(caller, 'page.restrict', pageId)
    }
    const result = await this.moves.move(pageId, {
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

        return this.pages.get(caller, pageId)
    }
  }
}
