// -- Imports bibliothèques --
import { Get, Param, Patch, Post, Put, Res } from '@nestjs/common'
import type { Response } from 'express'
import { z } from 'zod'

// -- Imports internes --
import {
  archivedSchema,
  pageChildrenSchema,
  pageSchema,
  toPage,
  toPageNode,
} from './document.dto.js'
import { PageExportService } from '../../page-export/page-export.service.js'
import { PageArchiveService } from '../../pages/page-archive.service.js'
import { PageContentService } from '../../pages/page-content.service.js'
import { PageMoveService } from '../../pages/page-move.service.js'
import {
  archivePageBody,
  movePageBody,
  placementOfBody,
  updatePageBody,
  writeContentBody,
} from '../../pages/page.schemas.js'
import { PageService } from '../../pages/page.service.js'
import { CurrentPrincipal } from '../../security/principal.js'
import type { Principal } from '../../security/principal.js'
import { RequirePermission } from '../../security/route-markers.js'
import { ApiV1, Operation, V1Body, V1Query } from '../core/operation.js'

const TAG = 'Pages'
const PAGE = { page: 'params.pageId' } as const

const readQuery = z
  .object({
    format: z
      .enum(['json', 'markdown'])
      .default('json')
      .describe(
        '`json` (default): the page with its content as document JSON; `markdown`: the page as Markdown text.',
      ),
  })
  .strict()

const read = {
  id: 'getPage',
  summary: 'Read a page',
  description:
    'A page the token cannot read, including one under a view restriction, answers 404. Attachments of a page are not part of version 1: Markdown links to them are not downloadable with a token.',
  tag: TAG,
  query: readQuery,
  response: pageSchema,
  alternates: [
    {
      contentType: 'text/markdown',
      description: 'The page as Markdown, with `?format=markdown`.',
      schema: z.string(),
    },
  ],
  errors: [400, 404, 409],
} as const

const children = {
  id: 'listPageChildren',
  summary: 'List the children of a page',
  tag: TAG,
  response: pageChildrenSchema,
  errors: [404],
} as const

const update = {
  id: 'updatePage',
  summary: 'Update a page',
  description:
    'Title, icon, icon colour (`null` clears them) and kind. A page becomes a folder only when it is empty and has no comments, attachments or versions, otherwise 409 `page_not_empty`.',
  tag: TAG,
  body: updatePageBody,
  response: pageSchema,
  errors: [400, 403, 404, 409],
} as const

const move = {
  id: 'movePage',
  summary: 'Move a page',
  description:
    'Under another parent (`null` for the root) and/or among its new siblings, in the same space or, with `spaceId`, in another one.',
  tag: TAG,
  body: movePageBody,
  response: pageSchema,
  errors: [400, 403, 404, 409],
} as const

const archive = {
  id: 'archivePage',
  summary: 'Archive a page',
  description:
    'A page with children needs `withChildren: true`, otherwise 409 `page_has_children`. A subtree that holds a page the caller cannot read or delete is refused with 409 `page_subtree_protected`, whatever `withChildren` says.',
  tag: TAG,
  body: archivePageBody,
  response: archivedSchema,
  errors: [400, 403, 404, 409],
} as const

const restore = {
  id: 'restorePage',
  summary: 'Restore an archived page',
  tag: TAG,
  response: pageSchema,
  errors: [403, 404, 409],
} as const

const replaceContent = {
  id: 'replacePageContent',
  summary: 'Replace the content of a page',
  description:
    'The write goes through the collaboration document, so open editors receive it. With `baseUpdatedAt`, a page edited since answers 409 `page_stale`.',
  tag: TAG,
  body: writeContentBody,
  response: pageSchema,
  errors: [400, 403, 404, 409],
} as const

/** Pages : lecture, enfants, titre et icône, déplacement, archivage et contenu. */
@ApiV1('pages')
export class V1PagesController {
  constructor(
    private readonly pages: PageService,
    private readonly moves: PageMoveService,
    private readonly archives: PageArchiveService,
    private readonly contents: PageContentService,
    private readonly exports: PageExportService,
  ) {}

  @RequirePermission('page.read', PAGE)
  @Operation(read)
  @Get(':pageId')
  async get(
    @CurrentPrincipal() principal: Principal,
    @Param('pageId') pageId: string,
    @V1Query() query: z.infer<typeof readQuery>,
    @Res({ passthrough: true }) response: Response,
  ): Promise<ReturnType<typeof toPage> | string> {
    if (query.format === 'markdown') {
      response.setHeader('Content-Type', 'text/markdown; charset=utf-8')
      response.setHeader('X-Content-Type-Options', 'nosniff')

      return (await this.exports.export(principal, pageId)).markdown
    }

    return toPage(await this.pages.get(principal, pageId))
  }

  @RequirePermission('page.read', PAGE)
  @Operation(children)
  @Get(':pageId/children')
  async children(
    @CurrentPrincipal() principal: Principal,
    @Param('pageId') pageId: string,
  ): Promise<{ items: ReturnType<typeof toPageNode>[]; nextCursor: null }> {
    return {
      items: (await this.pages.children(principal, pageId)).map(toPageNode),
      nextCursor: null,
    }
  }

  @RequirePermission('page.edit', PAGE)
  @Operation(update)
  @Patch(':pageId')
  async update(
    @CurrentPrincipal() principal: Principal,
    @Param('pageId') pageId: string,
    @V1Body() body: z.infer<typeof updatePageBody>,
  ): Promise<ReturnType<typeof toPage>> {
    return toPage(
      await this.pages.update(principal, pageId, {
        ...(body.title === undefined ? {} : { title: body.title }),
        ...(body.kind === undefined ? {} : { kind: body.kind }),
        ...(body.icon === undefined ? {} : { icon: body.icon }),
        ...(body.iconColor === undefined ? {} : { iconColor: body.iconColor }),
      }),
    )
  }

  @RequirePermission('page.edit', PAGE)
  @Operation(replaceContent)
  @Put(':pageId/content')
  async writeContent(
    @CurrentPrincipal() principal: Principal,
    @Param('pageId') pageId: string,
    @V1Body() body: z.infer<typeof writeContentBody>,
  ): Promise<ReturnType<typeof toPage>> {
    return toPage(await this.contents.write(principal, pageId, body.content, body.baseUpdatedAt))
  }

  @RequirePermission('page.edit', PAGE)
  @Operation(move)
  @Post(':pageId/move')
  async move(
    @CurrentPrincipal() principal: Principal,
    @Param('pageId') pageId: string,
    @V1Body() input: z.infer<typeof movePageBody>,
  ): Promise<ReturnType<typeof toPage>> {
    return toPage(
      await this.moves.move(principal, pageId, {
        parentId: input.parentId,
        ...(input.spaceId === undefined ? {} : { spaceId: input.spaceId }),
        placement: placementOfBody(input),
        releaseInherited: input.releaseInherited ?? false,
      }),
    )
  }

  @RequirePermission('page.delete', PAGE)
  @Operation(archive)
  @Post(':pageId/archive')
  archive(
    @CurrentPrincipal() principal: Principal,
    @Param('pageId') pageId: string,
    @V1Body() body: z.infer<typeof archivePageBody>,
  ): Promise<{ archivedCount: number }> {
    return this.archives.archive(principal.userId, pageId, body.withChildren ?? false)
  }

  @RequirePermission('page.delete', PAGE)
  @Operation(restore)
  @Post(':pageId/restore')
  async restore(
    @CurrentPrincipal() principal: Principal,
    @Param('pageId') pageId: string,
  ): Promise<ReturnType<typeof toPage>> {
    return toPage(await this.archives.restore(principal, pageId))
  }
}
