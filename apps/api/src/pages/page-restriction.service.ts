// -- Imports bibliothèques --
import { BadRequestException, Injectable } from '@nestjs/common'

// -- Imports internes --
import { PageRestrictionRepo } from './page-restriction.repo.js'
import { PageService } from './page.service.js'
import type { PageRestrictions, PrincipalRef, RestrictionKind } from './page.types.js'
import { AuditService } from '../audit/audit.service.js'
import { AuthzService } from '../authz/authz.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { conflict } from '../authz/conflict.js'

/**
 * Restrictions d'une page : qui peut la lire, qui peut la modifier. Une restriction vaut pour tout le
 * sous-arbre, ne s'ajoute jamais aux droits de l'espace et ne laisse jamais la page sans lecteur actif.
 */
@Injectable()
export class PageRestrictionService {
  constructor(
    private readonly restrictions: PageRestrictionRepo,
    private readonly pages: PageService,
    private readonly authz: AuthzService,
    private readonly audit: AuditService,
  ) {}

  async read(pageId: string): Promise<PageRestrictions> {
    await this.pages.requireLive(pageId)

    return this.current(pageId)
  }

  /** Remplace la liste du genre donné ; la liste de lecture garde l'appelant, et toute liste un compte actif. */
  async set(
    caller: AuthzCaller,
    pageId: string,
    kind: RestrictionKind,
    principals: readonly PrincipalRef[],
  ): Promise<PageRestrictions> {
    await this.pages.requireWritable(pageId)
    const result = await this.restrictions.set(pageId, kind, principals, caller.userId)
    switch (result.kind) {
      case 'not_found':
      case 'unknown_principal':
        throw new BadRequestException('Requête invalide.')
      case 'empty':
        throw conflict('restriction_empty')
      case 'lockout':
        throw conflict('restriction_lockout')
      case 'set':
        await this.authz.bumpVersion()
        await this.audit.record({
          actorId: caller.userId,
          action: 'page.restrict',
          targetType: 'page',
          targetId: pageId,
          data: { kind, principals: principals.length },
        })
        for (const shareId of result.revokedGuestShares) {
          await this.audit.record({
            actorId: caller.userId,
            action: 'guest.share_revoked',
            targetType: 'guest_share',
            targetId: shareId,
            data: { pageId, reason: 'restricted' },
          })
        }

        return this.current(pageId)
    }
  }

  /** Lève la restriction propre du genre donné ; sans effet, ni événement, quand la page n'en portait pas. */
  async clear(caller: AuthzCaller, pageId: string, kind: RestrictionKind): Promise<void> {
    await this.pages.requireWritable(pageId)
    if (await this.restrictions.clear(pageId, kind)) {
      await this.authz.bumpVersion()
      await this.audit.record({
        actorId: caller.userId,
        action: 'page.unrestrict',
        targetType: 'page',
        targetId: pageId,
        data: { kind },
      })
    }
  }

  private async current(pageId: string): Promise<PageRestrictions> {
    const restrictions = await this.restrictions.read(pageId)
    if (restrictions === null) {
      throw new BadRequestException('Requête invalide.')
    }

    return restrictions
  }
}
