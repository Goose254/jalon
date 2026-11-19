// -- Imports bibliothèques --
import { Body, Controller, Get, HttpCode, Param, Patch, Post, Put } from '@nestjs/common'

// -- Imports internes --
import { PageArchiveService } from './page-archive.service.js'
import { PageContentService } from './page-content.service.js'
import { PageMoveService } from './page-move.service.js'
import {
  archivePageBody,
  createPageBody,
  movePageBody,
  placementOfBody,
  updatePageBody,
  writeContentBody,
} from './page.schemas.js'
import { PageService } from './page.service.js'
import type { ArchivedPage, ListingItem, PageChild, PageTree, PageView } from './page.types.js'
import { parseBody } from '../auth/request-context.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

const SPACE = { space: 'params.spaceId' } as const
const PAGE = { page: 'params.pageId' } as const

/** Au plus ce nombre de lignes dans la liste d'un dossier. */
const LISTING_LIMIT = 200

type ListingPage = { items: ListingItem[]; truncated: boolean }

/** Pages d'un espace : arbre, lecture, création, titre, contenu, déplacement, archivage. */
@Controller()
export class PagesController {
  constructor(
    private readonly pages: PageService,
    private readonly moves: PageMoveService,
    private readonly archives: PageArchiveService,
    private readonly contents: PageContentService,
  ) {}

  @RequirePermission('page.read', SPACE)
  @Get('spaces/:spaceId/pages')
  tree(
    @CurrentPrincipal() principal: Principal,
    @Param('spaceId') spaceId: string,
  ): Promise<PageTree> {
    return this.pages.tree(principal, spaceId)
  }

  @RequirePermission('page.read', SPACE)
  @Get('spaces/:spaceId/root-pages')
  async roots(
    @CurrentPrincipal() principal: Principal,
    @Param('spaceId') spaceId: string,
  ): Promise<{ pages: PageChild[] }> {
    return { pages: await this.pages.roots(principal, spaceId) }
  }

  @RequirePermission('page.read', SPACE)
  @Get('spaces/:spaceId/listing')
  spaceListing(
    @CurrentPrincipal() principal: Principal,
    @Param('spaceId') spaceId: string,
  ): Promise<ListingPage> {
    return this.pages.listing(principal, spaceId, null, LISTING_LIMIT)
  }

  @RequirePermission('page.delete', SPACE)
  @Get('spaces/:spaceId/pages/archived')
  async archived(
    @CurrentPrincipal() principal: Principal,
    @Param('spaceId') spaceId: string,
  ): Promise<{ pages: ArchivedPage[] }> {
    return { pages: await this.archives.list(principal, spaceId) }
  }

  @RequirePermission('page.create', SPACE)
  @Post('spaces/:spaceId/pages')
  create(
    @CurrentPrincipal() principal: Principal,
    @Param('spaceId') spaceId: string,
    @Body() body: unknown,
  ): Promise<PageView> {
    const input = parseBody(createPageBody, body)

    return this.pages.create(
      principal,
      spaceId,
      {
        title: input.title,
        parentId: input.parentId ?? null,
        ...(input.kind === undefined ? {} : { kind: input.kind }),
        ...(input.icon === undefined ? {} : { icon: input.icon }),
        ...(input.iconColor === undefined ? {} : { iconColor: input.iconColor }),
        ...(input.content === undefined ? {} : { content: input.content }),
      },
      placementOfBody(input),
    )
  }

  @RequirePermission('page.read', PAGE)
  @Get('pages/:pageId')
  get(
    @CurrentPrincipal() principal: Principal,
    @Param('pageId') pageId: string,
  ): Promise<PageView> {
    return this.pages.get(principal, pageId)
  }

  @RequirePermission('page.read', PAGE)
  @Get('pages/:pageId/children')
  async children(
    @CurrentPrincipal() principal: Principal,
    @Param('pageId') pageId: string,
  ): Promise<{ pages: PageChild[] }> {
    return { pages: await this.pages.children(principal, pageId) }
  }

  /** Le contenu d'un dossier, ou des pages à la racine de l'espace, en liste, bornée. */
  @RequirePermission('page.read', PAGE)
  @Get('pages/:pageId/listing')
  async listing(
    @CurrentPrincipal() principal: Principal,
    @Param('pageId') pageId: string,
  ): Promise<ListingPage> {
    const page = await this.pages.requireLive(pageId)

    return this.pages.listing(principal, page.spaceId, pageId, LISTING_LIMIT)
  }

  @RequirePermission('page.edit', PAGE)
  @Patch('pages/:pageId')
  update(
    @CurrentPrincipal() principal: Principal,
    @Param('pageId') pageId: string,
    @Body() body: unknown,
  ): Promise<PageView> {
    const input = parseBody(updatePageBody, body)

    return this.pages.update(principal, pageId, {
      ...(input.title === undefined ? {} : { title: input.title }),
      ...(input.kind === undefined ? {} : { kind: input.kind }),
      ...(input.icon === undefined ? {} : { icon: input.icon }),
      ...(input.iconColor === undefined ? {} : { iconColor: input.iconColor }),
    })
  }

  /** Remplace le contenu : l'écriture passe par le document collaboratif, les éditeurs ouverts la reçoivent. */
  @RequirePermission('page.edit', PAGE)
  @Put('pages/:pageId/content')
  writeContent(
    @CurrentPrincipal() principal: Principal,
    @Param('pageId') pageId: string,
    @Body() body: unknown,
  ): Promise<PageView> {
    const input = parseBody(writeContentBody, body)

    return this.contents.write(principal, pageId, input.content, input.baseUpdatedAt)
  }

  @RequirePermission('page.edit', PAGE)
  @Post('pages/:pageId/move')
  @HttpCode(200)
  move(
    @CurrentPrincipal() principal: Principal,
    @Param('pageId') pageId: string,
    @Body() body: unknown,
  ): Promise<PageView> {
    const input = parseBody(movePageBody, body)

    return this.moves.move(principal, pageId, {
      parentId: input.parentId,
      placement: placementOfBody(input),
      releaseInherited: input.releaseInherited ?? false,
    })
  }

  @RequirePermission('page.delete', PAGE)
  @Post('pages/:pageId/archive')
  @HttpCode(200)
  archive(
    @CurrentPrincipal() principal: Principal,
    @Param('pageId') pageId: string,
    @Body() body: unknown,
  ): Promise<{ archivedCount: number }> {
    const { withChildren } = parseBody(archivePageBody, body)

    return this.archives.archive(principal.userId, pageId, withChildren ?? false, principal.userId)
  }

  @RequirePermission('page.delete', PAGE)
  @Post('pages/:pageId/restore')
  @HttpCode(200)
  restore(
    @CurrentPrincipal() principal: Principal,
    @Param('pageId') pageId: string,
  ): Promise<PageView> {
    return this.archives.restore(principal, pageId)
  }
}
