// -- Imports bibliothèques --
import { firstNameSchema, jobTitleSchema, lastNameSchema } from '@jalon/shared'
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common'
import { z } from 'zod'

// -- Imports internes --
import { resourceId } from './admin-params.js'
import { UserAdminService } from './user-admin.service.js'
import { parseBody } from '../auth/request-context.js'
import type { CredentialSummary } from '../credentials/credential.types.js'
import type { StatusCounts, UserListItem, UserRecord } from '../identity/user.types.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'
import { toSessionView } from '../session/session.view.js'
import type { SessionView } from '../session/session.view.js'

const listQuery = z.object({
  status: z.enum(['invited', 'active', 'deactivated']).optional(),
  q: z.string().trim().min(1).max(100).optional(),
})
const roleBody = z.object({ isInstanceAdmin: z.boolean() })
const profileBody = z
  .object({
    firstName: firstNameSchema,
    lastName: lastNameSchema,
    jobTitle: jobTitleSchema.transform((value): string | null => (value === '' ? null : value)),
    email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  })
  .partial()
  .strict()
  .refine((body) => Object.keys(body).length > 0)

export type UsersResponse = { users: UserListItem[]; counts: StatusCounts }
export type UserDetailResponse = {
  user: UserListItem
  factors: CredentialSummary
  sessions: SessionView[]
}
export type ResetLinkResponse = { link: string; expiresAt: Date; mailSent: boolean }

/** Comptes de l'instance : consultation, activation, rôle, réinitialisation et sessions. */
@Controller('admin/users')
export class AdminUsersController {
  constructor(private readonly admin: UserAdminService) {}

  @RequirePermission('instance.users.manage')
  @Get()
  list(@Query() query: unknown): Promise<UsersResponse> {
    return this.admin.list(parseBody(listQuery, query))
  }

  @RequirePermission('instance.users.manage')
  @Get(':id')
  async detail(@Param('id') id: string): Promise<UserDetailResponse> {
    const { user, factors, sessions } = await this.admin.detail(resourceId(id))

    return { user, factors, sessions: sessions.map((session) => toSessionView(session, null)) }
  }

  @RequirePermission('instance.users.manage')
  @Patch(':id')
  async setRole(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<UserRecord> {
    const { isInstanceAdmin } = parseBody(roleBody, body)

    return this.admin.setInstanceAdmin(resourceId(id), isInstanceAdmin, principal.userId)
  }

  @RequirePermission('instance.users.manage')
  @Patch(':id/profile')
  changeProfile(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<UserListItem> {
    return this.admin.changeProfile(resourceId(id), parseBody(profileBody, body), principal.userId)
  }

  @RequirePermission('instance.users.manage')
  @Post(':id/deactivate')
  @HttpCode(200)
  deactivate(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
  ): Promise<UserRecord> {
    return this.admin.deactivate(resourceId(id), principal.userId)
  }

  @RequirePermission('instance.users.manage')
  @Post(':id/reactivate')
  @HttpCode(200)
  reactivate(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
  ): Promise<UserRecord> {
    return this.admin.reactivate(resourceId(id), principal.userId)
  }

  @RequirePermission('instance.users.manage')
  @Post(':id/reset-link')
  @HttpCode(200)
  async resetLink(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
  ): Promise<ResetLinkResponse> {
    const { link, expiresAt, mailSent } = await this.admin.resetLink(
      resourceId(id),
      principal.userId,
    )

    return { link, expiresAt, mailSent }
  }

  @RequirePermission('instance.users.manage')
  @Post(':id/sessions/revoke-all')
  @HttpCode(200)
  async revokeAll(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
  ): Promise<{ revoked: number }> {
    return { revoked: await this.admin.revokeAllSessions(resourceId(id), principal.userId) }
  }

  @RequirePermission('instance.users.manage')
  @Delete(':id/sessions/:ref')
  @HttpCode(204)
  revokeOne(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Param('ref') ref: string,
  ): Promise<void> {
    return this.admin.revokeSession(resourceId(id), ref, principal.userId)
  }
}
