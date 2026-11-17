// -- Imports bibliothèques --
import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common'

// -- Imports internes --
import { createSpaceBody, listSpacesQuery, updateSpaceBody } from './space.schemas.js'
import { SpaceService } from './space.service.js'
import type { SpaceView } from './space.types.js'
import { parseBody } from '../auth/request-context.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { Authenticated, RequirePermission } from '../security/route-markers.js'

const SPACE = { space: 'params.spaceId' } as const

/** Espaces documentaires : création, liste bornée par les droits de l'appelant, lecture, réglages, archivage. */
@Controller('spaces')
export class SpacesController {
  constructor(private readonly spaces: SpaceService) {}

  @RequirePermission('instance.spaces.create')
  @Post()
  create(@CurrentPrincipal() principal: Principal, @Body() body: unknown): Promise<SpaceView> {
    return this.spaces.create(principal, parseBody(createSpaceBody, body))
  }

  @Authenticated()
  @Get()
  async list(
    @CurrentPrincipal() principal: Principal,
    @Query() query: unknown,
  ): Promise<{ spaces: SpaceView[] }> {
    const { archived } = parseBody(listSpacesQuery, query)
    const filter = archived === 'all' ? undefined : archived === 'true'

    return { spaces: await this.spaces.list(principal, filter) }
  }

  @RequirePermission('page.read', SPACE)
  @Get(':spaceId')
  get(
    @CurrentPrincipal() principal: Principal,
    @Param('spaceId') spaceId: string,
  ): Promise<SpaceView> {
    return this.spaces.get(principal, spaceId)
  }

  @RequirePermission('space.settings.manage', SPACE)
  @Patch(':spaceId')
  update(
    @CurrentPrincipal() principal: Principal,
    @Param('spaceId') spaceId: string,
    @Body() body: unknown,
  ): Promise<SpaceView> {
    return this.spaces.update(principal, spaceId, parseBody(updateSpaceBody, body))
  }

  @RequirePermission('space.settings.manage', SPACE)
  @Post(':spaceId/archive')
  @HttpCode(200)
  archive(
    @CurrentPrincipal() principal: Principal,
    @Param('spaceId') spaceId: string,
  ): Promise<SpaceView> {
    return this.spaces.setArchived(principal, spaceId, true)
  }

  @RequirePermission('space.settings.manage', SPACE)
  @Post(':spaceId/restore')
  @HttpCode(200)
  restore(
    @CurrentPrincipal() principal: Principal,
    @Param('spaceId') spaceId: string,
  ): Promise<SpaceView> {
    return this.spaces.setArchived(principal, spaceId, false)
  }
}
