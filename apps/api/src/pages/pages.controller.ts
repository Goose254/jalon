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
  renamePageBody,
  writeContentBody,
} from './page.schemas.js'
import { PageService } from './page.service.js'
import type { ArchivedPage, PageChild, PageTree, PageView } from './page.types.js'
import { parseBody } from '../auth/request-context.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

const SPACE = { space: 'params.spaceId' } as const
const PAGE = { page: 'params.pageId' } as const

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

  @RequirePermission('page.edit', PAGE)
  @Patch('pages/:pageId')
  rename(
    @CurrentPrincipal() principal: Principal,
    @Param('pageId') pageId: string,
    @Body() body: unknown,
  ): Promise<PageView> {
    return this.pages.rename(principal, pageId, parseBody(renamePageBody, body).title)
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

    return this.archives.archive(pageId, withChildren ?? false, principal.userId)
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
