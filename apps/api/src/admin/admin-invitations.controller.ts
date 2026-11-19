// -- Imports bibliothèques --
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  HttpCode,
  NotFoundException,
  Param,
  Post,
} from '@nestjs/common'
import { z } from 'zod'

// -- Imports internes --
import { resourceId } from './admin-params.js'
import { UserAdminService, stateConflict } from './user-admin.service.js'
import { parseBody } from '../auth/request-context.js'
import { InvitationError, InvitationService } from '../identity/invitation.service.js'
import type { IssuedInvitation } from '../identity/invitation.types.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

const inviteBody = z.object({ email: z.string().max(254), grantsAdmin: z.boolean().optional() })

/** Le lien n'est renvoyé qu'ici, à la création : l'instance n'en garde que l'empreinte. */
export type IssuedInvitationResponse = IssuedInvitation

/** Invitations à créer un compte : pose, renouvellement et révocation. */
@Controller('admin/invitations')
export class AdminInvitationsController {
  constructor(
    private readonly invitations: InvitationService,
    private readonly users: UserAdminService,
  ) {}

  @RequirePermission('instance.users.manage')
  @Post()
  @HttpCode(201)
  async create(
    @CurrentPrincipal() principal: Principal,
    @Body() body: unknown,
  ): Promise<IssuedInvitationResponse> {
    const { email, grantsAdmin } = parseBody(inviteBody, body)
    if (grantsAdmin === true) {
      await this.users.assertHoldsEveryInstanceKey(principal.userId)
    }
    try {
      return await this.invitations.create({
        email,
        grantsAdmin: grantsAdmin ?? false,
        invitedById: principal.userId,
      })
    } catch (error) {
      if (error instanceof InvitationError) {
        throw error.reason === 'email_invalid'
          ? new BadRequestException({ statusCode: 400, message: error.message })
          : new ConflictException({ statusCode: 409, message: error.message })
      }
      throw error
    }
  }

  @RequirePermission('instance.users.manage')
  @Post(':id/renew')
  @HttpCode(200)
  async renew(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
  ): Promise<IssuedInvitationResponse> {
    try {
      const issued = await this.invitations.renew(resourceId(id), principal.userId)
      if (issued === null) {
        throw new NotFoundException()
      }

      return issued
    } catch (error) {
      throw error instanceof InvitationError ? stateConflict() : error
    }
  }

  @RequirePermission('instance.users.manage')
  @Delete(':id')
  @HttpCode(204)
  async revoke(@CurrentPrincipal() principal: Principal, @Param('id') id: string): Promise<void> {
    if (!(await this.invitations.revoke(resourceId(id), principal.userId))) {
      throw new NotFoundException()
    }
  }
}
