// -- Imports bibliothèques --
import { Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common'
import { z } from 'zod'

// -- Imports internes --
import { resourceId } from './admin-params.js'
import { parseBody } from '../auth/request-context.js'
import { AccessRequestService } from '../identity/access-request.service.js'
import type { AccessRequestRow } from '../identity/access-request.types.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

const listQuery = z.object({ status: z.enum(['pending', 'approved', 'refused']).optional() })

/** File des demandes d'accès : consultation, approbation et refus. */
@Controller('admin/access-requests')
export class AdminAccessRequestsController {
  constructor(private readonly requests: AccessRequestService) {}

  @RequirePermission('instance.users.manage')
  @Get()
  async list(@Query() query: unknown): Promise<{ requests: AccessRequestRow[] }> {
    return { requests: await this.requests.list(parseBody(listQuery, query).status) }
  }

  @RequirePermission('instance.users.manage')
  @Post(':id/approve')
  @HttpCode(200)
  approve(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
  ): Promise<AccessRequestRow> {
    return this.requests.approve(resourceId(id), principal.userId)
  }

  @RequirePermission('instance.users.manage')
  @Post(':id/refuse')
  @HttpCode(200)
  refuse(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
  ): Promise<AccessRequestRow> {
    return this.requests.refuse(resourceId(id), principal.userId)
  }
}
