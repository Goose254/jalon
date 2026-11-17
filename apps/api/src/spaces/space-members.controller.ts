// -- Imports bibliothèques --
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common'

// -- Imports internes --
import { SpaceMemberService } from './space-member.service.js'
import { resourceId } from '../admin/admin-params.js'
import { parseBody } from '../auth/request-context.js'
import type { BindingView } from '../authz/binding.view.js'
import type { GrantableRole } from '../projects/project-member.service.js'
import { principalBody, roleBody } from '../projects/project.schemas.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

const SPACE = { space: 'params.spaceId' } as const

/** Membres d'un espace autonome et rôles qu'on peut y accorder. */
@Controller('spaces/:spaceId')
export class SpaceMembersController {
  constructor(private readonly members: SpaceMemberService) {}

  @RequirePermission('page.read', SPACE)
  @Get('members')
  async list(@Param('spaceId') spaceId: string): Promise<{ members: BindingView[] }> {
    return { members: await this.members.list(spaceId) }
  }

  @RequirePermission('space.members.manage', SPACE)
  @Post('members')
  add(
    @CurrentPrincipal() principal: Principal,
    @Param('spaceId') spaceId: string,
    @Body() body: unknown,
  ): Promise<BindingView> {
    return this.members.add(principal, spaceId, parseBody(principalBody, body))
  }

  @RequirePermission('space.members.manage', SPACE)
  @Patch('members/:bindingId')
  change(
    @CurrentPrincipal() principal: Principal,
    @Param('spaceId') spaceId: string,
    @Param('bindingId') bindingId: string,
    @Body() body: unknown,
  ): Promise<BindingView> {
    const { role } = parseBody(roleBody, body)

    return this.members.change(principal, spaceId, resourceId(bindingId), role)
  }

  @RequirePermission('space.members.manage', SPACE)
  @Delete('members/:bindingId')
  @HttpCode(204)
  remove(
    @CurrentPrincipal() principal: Principal,
    @Param('spaceId') spaceId: string,
    @Param('bindingId') bindingId: string,
  ): Promise<void> {
    return this.members.remove(principal, spaceId, resourceId(bindingId))
  }

  // Ouverte aux lecteurs ; le service réserve la réponse à qui gère les membres.
  @RequirePermission('page.read', SPACE)
  @Get('roles')
  async roles(
    @CurrentPrincipal() principal: Principal,
    @Param('spaceId') spaceId: string,
  ): Promise<{ roles: GrantableRole[] }> {
    return { roles: await this.members.grantableRoles(principal, spaceId) }
  }
}
