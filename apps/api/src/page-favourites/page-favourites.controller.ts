// -- Imports bibliothèques --
import { Controller, Delete, Get, HttpCode, Param, Put } from '@nestjs/common'

// -- Imports internes --
import { PageFavouriteRepo } from './page-favourite.repo.js'
import { AuthzService } from '../authz/authz.service.js'
import { PageService } from '../pages/page.service.js'
import type { PageLink } from '../references/reference.types.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { Authenticated, RequirePermission } from '../security/route-markers.js'

const PAGE = { page: 'params.pageId' } as const

/** Favoris de la personne sur des pages et des dossiers : liste, ajout, retrait. */
@Controller()
export class PageFavouritesController {
  constructor(
    private readonly favourites: PageFavouriteRepo,
    private readonly pages: PageService,
    private readonly authz: AuthzService,
  ) {}

  /** Les favoris que la personne lit encore ; les autres sont absents, sans erreur. */
  @Authenticated()
  @Get('page-favourites')
  async list(@CurrentPrincipal() principal: Principal): Promise<{ items: PageLink[] }> {
    return {
      items: await this.favourites.list(
        principal.userId,
        await this.authz.readableSpaceScope(principal),
      ),
    }
  }

  @RequirePermission('page.read', PAGE)
  @Put('pages/:pageId/favourite')
  @HttpCode(204)
  async add(
    @CurrentPrincipal() principal: Principal,
    @Param('pageId') pageId: string,
  ): Promise<void> {
    await this.pages.requireLive(pageId)
    await this.favourites.add(principal.userId, pageId)
  }

  @RequirePermission('page.read', PAGE)
  @Delete('pages/:pageId/favourite')
  @HttpCode(204)
  async remove(
    @CurrentPrincipal() principal: Principal,
    @Param('pageId') pageId: string,
  ): Promise<void> {
    await this.favourites.remove(principal.userId, pageId)
  }
}
