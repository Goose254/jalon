// -- Imports bibliothèques --
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common'

// -- Imports internes --
import { createLinkBody, updateLinkBody } from './link.schemas.js'
import { LinkService } from './link.service.js'
import type { LinkHealthState, LinkView } from './link.types.js'
import { resourceId } from '../../admin/admin-params.js'
import { parseBody } from '../../auth/request-context.js'
import { CurrentPrincipal } from '../../security/principal.js'
import type { Principal } from '../../security/principal.js'
import { RequirePermission } from '../../security/route-markers.js'
import { ConnectionService } from '../connections/connection.service.js'
import type { ConnectionChoice } from '../connections/connection.types.js'

const PROJECT = { project: 'params.projectId' } as const

/** Liens d'un projet avec des projets GitLab, réservés à qui gère les réglages du projet. */
@Controller('projects/:projectId/gitlab')
export class LinksController {
  constructor(
    private readonly links: LinkService,
    private readonly connections: ConnectionService,
  ) {}

  /** Les connexions de l'instance parmi lesquelles choisir ; sans jeton ni robot. */
  @RequirePermission('project.settings.manage', PROJECT)
  @Get('connections')
  connectionChoices(): Promise<{ connections: ConnectionChoice[] }> {
    return this.connections.choices()
  }

  @RequirePermission('project.settings.manage', PROJECT)
  @Get('links')
  list(@Param('projectId') projectId: string): Promise<{ links: LinkView[] }> {
    return this.links.list(projectId)
  }

  @RequirePermission('project.settings.manage', PROJECT)
  @Post('links')
  create(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Body() body: unknown,
  ): Promise<LinkView> {
    return this.links.create(principal, projectId, parseBody(createLinkBody, body))
  }

  @RequirePermission('project.settings.manage', PROJECT)
  @Patch('links/:linkId')
  update(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('linkId') linkId: string,
    @Body() body: unknown,
  ): Promise<LinkView> {
    return this.links.update(
      principal,
      projectId,
      resourceId(linkId),
      parseBody(updateLinkBody, body),
    )
  }

  @RequirePermission('project.settings.manage', PROJECT)
  @Delete('links/:linkId')
  remove(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('linkId') linkId: string,
  ): Promise<{ hookRemoved: boolean }> {
    return this.links.remove(principal, projectId, resourceId(linkId))
  }

  /** Enregistre le webhook d'un lien qui n'en a pas encore. */
  @RequirePermission('project.settings.manage', PROJECT)
  @Post('links/:linkId/register-webhook')
  @HttpCode(200)
  registerWebhook(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('linkId') linkId: string,
  ): Promise<LinkView> {
    return this.links.registerWebhook(principal, projectId, resourceId(linkId))
  }

  @RequirePermission('project.settings.manage', PROJECT)
  @Get('links/:linkId/health')
  health(
    @Param('projectId') projectId: string,
    @Param('linkId') linkId: string,
  ): Promise<{ state: LinkHealthState }> {
    return this.links.health(projectId, resourceId(linkId))
  }
}
