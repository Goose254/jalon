// -- Imports bibliothèques --
import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common'

// -- Imports internes --
import { createLinkBody } from './link.schemas.js'
import { LinkService } from './link.service.js'
import type { LinkView } from './link.types.js'
import { resourceId } from '../admin/admin-params.js'
import { parseBody } from '../auth/request-context.js'
import { issueNumber } from '../issues/issue-params.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const

/** Liens d'un ticket avec d'autres tickets : liste, création, suppression. */
@Controller('projects/:projectId/issues/:number/links')
export class LinksController {
  constructor(private readonly links: LinkService) {}

  @RequirePermission('project.read', PROJECT)
  @Get()
  async list(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('number') number: string,
  ): Promise<{ links: LinkView[] }> {
    return { links: await this.links.list(principal, projectId, issueNumber(number)) }
  }

  // Les droits dépendent du ticket (`issue.edit.any`, ou `issue.edit.own` sur le sien) : le service les décide.
  @RequirePermission('project.read', PROJECT)
  @Post()
  create(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('number') number: string,
    @Body() body: unknown,
  ): Promise<LinkView> {
    return this.links.create(
      principal,
      projectId,
      issueNumber(number),
      parseBody(createLinkBody, body),
    )
  }

  @RequirePermission('project.read', PROJECT)
  @Delete(':linkId')
  @HttpCode(204)
  remove(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('number') number: string,
    @Param('linkId') linkId: string,
  ): Promise<void> {
    return this.links.remove(principal, projectId, issueNumber(number), resourceId(linkId))
  }
}
