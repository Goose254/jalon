// -- Imports bibliothèques --
import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Post,
  Req,
} from '@nestjs/common'
import type { Request } from 'express'

// -- Imports internes --
import { AuditService } from '../audit/audit.service.js'
import { originOf } from '../auth/request-context.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { ConnectionService } from '../oauth/connection.service.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { Authenticated, GuestAllowed } from '../security/route-markers.js'
import { SessionService, sessionRefOf } from '../session/session.service.js'
import { toSessionView } from '../session/session.view.js'
import type { SessionView } from '../session/session.view.js'

/**
 * Sessions ouvertes du compte connecté. Une référence d'un autre compte est inconnue (404). Fermer les autres sessions
 * déconnecte aussi les assistants du compte : une personne qui chasse un intrus ne lui laisse pas d'accès par ce biais.
 */
@Controller('account/sessions')
export class AccountSessionsController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: Env,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
    private readonly assistants: ConnectionService,
  ) {}

  @Authenticated()
  @GuestAllowed('GST-07')
  @Get()
  async list(@CurrentPrincipal() principal: Principal): Promise<{ sessions: SessionView[] }> {
    const current = sessionRefOf(principal.sessionId)
    const sessions = await this.sessions.list(principal.userId)

    return {
      sessions: sessions
        .map((session) => toSessionView(session, current))
        .sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt)),
    }
  }

  @Authenticated()
  @GuestAllowed('GST-08')
  @Post('revoke-others')
  @HttpCode(200)
  async revokeOthers(
    @CurrentPrincipal() principal: Principal,
    @Req() request: Request,
  ): Promise<{ revoked: number; revokedAssistants: number }> {
    const revoked = await this.sessions.destroyOthers(principal.userId, principal.sessionId)
    const revokedAssistants = await this.assistants.revokeAll(principal.userId, {
      actorId: principal.userId,
      reason: 'other_sessions_revoked',
      ip: originOf(request, this.config).ip,
    })
    await this.record(principal, 'account.sessions.revoked_others', request, {
      revoked,
      revokedAssistants,
    })

    return { revoked, revokedAssistants }
  }

  @Authenticated()
  @GuestAllowed('GST-09')
  @Delete(':ref')
  @HttpCode(204)
  async revoke(
    @CurrentPrincipal() principal: Principal,
    @Param('ref') ref: string,
    @Req() request: Request,
  ): Promise<void> {
    if (!(await this.sessions.destroyByRef(principal.userId, ref))) {
      throw new NotFoundException()
    }
    await this.record(principal, 'account.session.revoked', request)
  }

  private record(
    principal: Principal,
    action: string,
    request: Request,
    data?: { revoked: number; revokedAssistants: number },
  ): Promise<void> {
    return this.audit.record({
      actorId: principal.userId,
      action,
      targetType: 'user',
      targetId: principal.userId,
      data,
      ip: originOf(request, this.config).ip,
    })
  }
}
