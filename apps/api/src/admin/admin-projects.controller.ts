// -- Imports bibliothèques --
import { Body, Controller, Get, Param, Post } from '@nestjs/common'
import { z } from 'zod'

// -- Imports internes --
import { resourceId } from './admin-params.js'
import { ProjectAdminService } from './project-admin.service.js'
import type { ProjectAdminView } from './project-admin.service.js'
import { parseBody } from '../auth/request-context.js'
import type { BindingView } from '../authz/binding.view.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

const selfGrantBody = z.object({ role: z.string().min(1).max(80) })

/** Projets de l'instance pour son administrateur, et l'accord qu'il se donne pour entrer dans l'un d'eux. */
@Controller('admin/projects')
export class AdminProjectsController {
  constructor(private readonly projects: ProjectAdminService) {}

  @RequirePermission('instance.projects.administer')
  @Get()
  async list(): Promise<{ projects: ProjectAdminView[] }> {
    return { projects: await this.projects.list() }
  }

  @RequirePermission('instance.projects.administer')
  @Post(':projectId/self-grant')
  selfGrant(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Body() body: unknown,
  ): Promise<BindingView> {
    const { role } = parseBody(selfGrantBody, body)

    return this.projects.selfGrant(principal, resourceId(projectId), role)
  }
}
