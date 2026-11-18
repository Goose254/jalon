// -- Imports bibliothèques --
import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query, Res } from '@nestjs/common'
import type { Response } from 'express'

// -- Imports internes --
import { createVersionBody, labelVersionBody, versionsQuery } from './page-version.schemas.js'
import { PageVersionService } from './page-version.service.js'
import type {
  VersionCreated,
  VersionDetail,
  VersionPage,
  VersionSummary,
} from './page-version.types.js'
import { resourceId } from '../admin/admin-params.js'
import { parseBody } from '../auth/request-context.js'
import type { PageView } from '../pages/page.types.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

const PAGE = { page: 'params.pageId' } as const

/** Historique d'une page : liste, lecture, version sur demande, nom et reprise. */
@Controller('pages/:pageId/versions')
export class PageVersionsController {
  constructor(private readonly versions: PageVersionService) {}

  @RequirePermission('page.read', PAGE)
  @Get()
  list(@Param('pageId') pageId: string, @Query() query: unknown): Promise<VersionPage> {
    const { cursor, limit } = parseBody(versionsQuery, query)

    return this.versions.list(pageId, cursor, limit)
  }

  @RequirePermission('page.read', PAGE)
  @Get(':versionId')
  read(
    @Param('pageId') pageId: string,
    @Param('versionId') versionId: string,
  ): Promise<VersionDetail> {
    return this.versions.read(pageId, resourceId(versionId))
  }

  /** 201 quand une version est créée, 200 quand rien n'a changé depuis la dernière. */
  @RequirePermission('page.edit', PAGE)
  @Post()
  async create(
    @CurrentPrincipal() principal: Principal,
    @Param('pageId') pageId: string,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: Response,
  ): Promise<VersionCreated> {
    const result = await this.versions.create(
      principal,
      pageId,
      parseBody(createVersionBody, body).label ?? null,
    )
    response.status(result.created ? 201 : 200)

    return result
  }

  @RequirePermission('page.edit', PAGE)
  @Patch(':versionId')
  label(
    @Param('pageId') pageId: string,
    @Param('versionId') versionId: string,
    @Body() body: unknown,
  ): Promise<VersionSummary> {
    return this.versions.setLabel(
      pageId,
      resourceId(versionId),
      parseBody(labelVersionBody, body).label,
    )
  }

  @RequirePermission('page.edit', PAGE)
  @Post(':versionId/restore')
  @HttpCode(200)
  restore(
    @CurrentPrincipal() principal: Principal,
    @Param('pageId') pageId: string,
    @Param('versionId') versionId: string,
  ): Promise<PageView> {
    return this.versions.restore(principal, pageId, resourceId(versionId))
  }
}
