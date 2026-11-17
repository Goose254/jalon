// -- Imports bibliothèques --
import { Body, Controller, Get, Param, Post } from '@nestjs/common'
import { z } from 'zod'

// -- Imports internes --
import { resourceId } from './admin-params.js'
import { SpaceAdminService } from './space-admin.service.js'
import type { SpaceAdminView } from './space-admin.service.js'
import { parseBody } from '../auth/request-context.js'
import type { BindingView } from '../authz/binding.view.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

const selfGrantBody = z.object({ role: z.string().min(1).max(80) })

/** Espaces de l'instance pour son administrateur, et l'accord qu'il se donne pour entrer dans l'un d'eux. */
@Controller('admin/spaces')
export class AdminSpacesController {
  constructor(private readonly spaces: SpaceAdminService) {}

  @RequirePermission('instance.projects.administer')
  @Get()
  async list(): Promise<{ spaces: SpaceAdminView[] }> {
    return { spaces: await this.spaces.list() }
  }

  @RequirePermission('instance.projects.administer')
  @Post(':spaceId/self-grant')
  selfGrant(
    @CurrentPrincipal() principal: Principal,
    @Param('spaceId') spaceId: string,
    @Body() body: unknown,
  ): Promise<BindingView> {
    const { role } = parseBody(selfGrantBody, body)

    return this.spaces.selfGrant(principal, resourceId(spaceId), role)
  }
}
