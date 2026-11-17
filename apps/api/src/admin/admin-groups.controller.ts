// -- Imports bibliothèques --
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common'
import { z } from 'zod'

// -- Imports internes --
import { resourceId } from './admin-params.js'
import { GroupAdminService } from './group-admin.service.js'
import type { GroupDetail } from './group-admin.service.js'
import { parseBody } from '../auth/request-context.js'
import type { GroupMemberRecord, GroupRecord } from '../authz/group.repo.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

const nameBody = z.object({ name: z.string().trim().min(1).max(80) }).strict()
const memberBody = z.object({ userId: z.uuid() }).strict()

/** Groupes locaux, leurs membres et les accords qu'ils portent. */
@Controller('admin/groups')
export class AdminGroupsController {
  constructor(private readonly groups: GroupAdminService) {}

  @RequirePermission('instance.groups.manage')
  @Get()
  async list(): Promise<{ groups: GroupRecord[] }> {
    return { groups: await this.groups.list() }
  }

  @RequirePermission('instance.groups.manage')
  @Post()
  create(@CurrentPrincipal() principal: Principal, @Body() body: unknown): Promise<GroupRecord> {
    return this.groups.create(principal, parseBody(nameBody, body).name)
  }

  @RequirePermission('instance.groups.manage')
  @Get(':id')
  detail(@CurrentPrincipal() principal: Principal, @Param('id') id: string): Promise<GroupDetail> {
    return this.groups.detail(principal, resourceId(id))
  }

  @RequirePermission('instance.groups.manage')
  @Patch(':id')
  rename(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<GroupRecord> {
    const { name } = parseBody(nameBody, body)

    return this.groups.rename(principal, resourceId(id), name)
  }

  @RequirePermission('instance.groups.manage')
  @Delete(':id')
  @HttpCode(204)
  delete(@CurrentPrincipal() principal: Principal, @Param('id') id: string): Promise<void> {
    return this.groups.delete(principal, resourceId(id))
  }

  @RequirePermission('instance.groups.manage')
  @Post(':id/members')
  addMember(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<GroupMemberRecord> {
    const { userId } = parseBody(memberBody, body)

    return this.groups.addMember(principal, resourceId(id), userId)
  }

  @RequirePermission('instance.groups.manage')
  @Delete(':id/members/:userId')
  @HttpCode(204)
  removeMember(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Param('userId') userId: string,
  ): Promise<void> {
    return this.groups.removeMember(principal, resourceId(id), resourceId(userId))
  }
}
