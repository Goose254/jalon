// -- Imports bibliothèques --
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common'

// -- Imports internes --
import { ProjectMemberService } from './project-member.service.js'
import type { GrantableRole } from './project-member.service.js'
import { principalBody, roleBody } from './project.schemas.js'
import { resourceId } from '../admin/admin-params.js'
import { parseBody } from '../auth/request-context.js'
import type { BindingView } from '../authz/binding.view.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const

/** Membres d'un projet et rôles qu'on peut y accorder. */
@Controller('projects/:projectId')
export class ProjectMembersController {
  constructor(private readonly members: ProjectMemberService) {}

  @RequirePermission('project.read', PROJECT)
  @Get('members')
  async list(@Param('projectId') projectId: string): Promise<{ members: BindingView[] }> {
    return { members: await this.members.list(projectId) }
  }

  @RequirePermission('project.members.manage', PROJECT)
  @Post('members')
  add(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Body() body: unknown,
  ): Promise<BindingView> {
    return this.members.add(principal, projectId, parseBody(principalBody, body))
  }

  @RequirePermission('project.members.manage', PROJECT)
  @Patch('members/:bindingId')
  change(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('bindingId') bindingId: string,
    @Body() body: unknown,
  ): Promise<BindingView> {
    const { role } = parseBody(roleBody, body)

    return this.members.change(principal, projectId, resourceId(bindingId), role)
  }

  @RequirePermission('project.members.manage', PROJECT)
  @Delete('members/:bindingId')
  @HttpCode(204)
  remove(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('bindingId') bindingId: string,
  ): Promise<void> {
    return this.members.remove(principal, projectId, resourceId(bindingId))
  }

  @RequirePermission('project.members.manage', PROJECT)
  @Get('roles')
  async roles(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
  ): Promise<{ roles: GrantableRole[] }> {
    return { roles: await this.members.grantableRoles(principal, projectId) }
  }
}
