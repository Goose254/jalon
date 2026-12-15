// -- Imports bibliothèques --
import { guestInviteSchema, guestScopeRefSchema, guestSwitchSchema } from '@jalon/shared'
import type { GuestAdminView } from '@jalon/shared'
import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common'

// -- Imports internes --
import { GuestAdminService } from './guest-admin.service.js'
import { GuestEnrolmentService } from './guest-enrolment.service.js'
import { resourceId } from '../admin/admin-params.js'
import { parseBody } from '../auth/request-context.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

/**
 * Invités de l'instance : la liste, l'invitation, le rattachement aux projets et espaces et les comptes sous
 * `instance.users.manage`, l'interrupteur général sous `instance.settings.manage`.
 */
@Controller('admin/guests')
export class GuestAdminController {
  constructor(
    private readonly guests: GuestAdminService,
    private readonly enrolment: GuestEnrolmentService,
  ) {}

  @RequirePermission('instance.users.manage')
  @Get()
  view(): Promise<GuestAdminView> {
    return this.guests.view()
  }

  @RequirePermission('instance.settings.manage')
  @Put('settings')
  setSwitch(
    @CurrentPrincipal() principal: Principal,
    @Body() body: unknown,
  ): Promise<GuestAdminView> {
    return this.guests.setSwitch(principal, parseBody(guestSwitchSchema, body).enabled)
  }

  @RequirePermission('instance.users.manage')
  @Post()
  async invite(
    @CurrentPrincipal() principal: Principal,
    @Body() body: unknown,
  ): Promise<GuestAdminView> {
    await this.enrolment.invite(principal, parseBody(guestInviteSchema, body))

    return this.guests.view()
  }

  @RequirePermission('instance.users.manage')
  @Post(':guestId/scopes')
  @HttpCode(200)
  async attach(
    @CurrentPrincipal() principal: Principal,
    @Param('guestId') guestId: string,
    @Body() body: unknown,
  ): Promise<GuestAdminView> {
    await this.enrolment.attach(
      principal,
      resourceId(guestId),
      parseBody(guestScopeRefSchema, body),
    )

    return this.guests.view()
  }

  @RequirePermission('instance.users.manage')
  @Delete(':guestId/scopes/:kind/:scopeId')
  async detach(
    @CurrentPrincipal() principal: Principal,
    @Param('guestId') guestId: string,
    @Param('kind') kind: string,
    @Param('scopeId') scopeId: string,
  ): Promise<GuestAdminView> {
    await this.enrolment.detach(
      principal,
      resourceId(guestId),
      parseBody(guestScopeRefSchema, { kind, id: scopeId }),
    )

    return this.guests.view()
  }

  @RequirePermission('instance.users.manage')
  @Post(':guestId/deactivate')
  @HttpCode(200)
  deactivate(
    @CurrentPrincipal() principal: Principal,
    @Param('guestId') guestId: string,
  ): Promise<GuestAdminView> {
    return this.guests.deactivate(principal, resourceId(guestId))
  }

  @RequirePermission('instance.users.manage')
  @Post(':guestId/activate')
  @HttpCode(200)
  activate(
    @CurrentPrincipal() principal: Principal,
    @Param('guestId') guestId: string,
  ): Promise<GuestAdminView> {
    return this.guests.activate(principal, resourceId(guestId))
  }

  @RequirePermission('instance.users.manage')
  @Delete(':guestId')
  @HttpCode(204)
  remove(
    @CurrentPrincipal() principal: Principal,
    @Param('guestId') guestId: string,
  ): Promise<void> {
    return this.guests.remove(principal, resourceId(guestId))
  }
}
