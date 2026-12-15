// -- Imports bibliothèques --
import { inboundMailSettingsSchema } from '@jalon/shared'
import type { InboundLogPage, InboundMailSettingsView, InboundTestResult } from '@jalon/shared'
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common'
import type { Request } from 'express'
import { z } from 'zod'

// -- Imports internes --
import { InboundMailSettingsService } from './inbound-mail-settings.service.js'
import { InboundMailRepo } from './inbound-mail.repo.js'
import { decodeCursor, encodeCursor } from '../audit/audit-cursor.js'
import { originOf, parseBody } from '../auth/request-context.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'
import type { SettingsActor } from '../settings/settings-admin.service.js'
import { rethrowSettingsError } from '../settings/settings-errors.js'

const LOG_PAGE = 50

const logQuery = z.object({ cursor: z.string().min(1).max(200).optional() })

/**
 * Courriel entrant de l'instance : réglages (le mot de passe n'est jamais rendu), essai de connexion et journal des
 * messages reçus, sous la même clé que les autres réglages de l'instance.
 */
@Controller('admin/inbound-mail')
export class AdminInboundMailController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: Env,
    private readonly settings: InboundMailSettingsService,
    private readonly repo: InboundMailRepo,
  ) {}

  @RequirePermission('instance.settings.manage')
  @Get()
  view(): Promise<InboundMailSettingsView> {
    return this.settings.view()
  }

  @RequirePermission('instance.settings.manage')
  @Put()
  @HttpCode(204)
  async save(
    @CurrentPrincipal() principal: Principal,
    @Req() request: Request,
    @Body() body: unknown,
  ): Promise<void> {
    try {
      await this.settings.save(
        parseBody(inboundMailSettingsSchema, body),
        this.actor(principal, request),
      )
    } catch (error) {
      rethrowSettingsError(error)
    }
  }

  /** Se connecte à la boîte réglée et rend la classe du résultat. */
  @RequirePermission('instance.settings.manage')
  @Post('test')
  @HttpCode(200)
  async test(
    @CurrentPrincipal() principal: Principal,
    @Req() request: Request,
  ): Promise<{ result: InboundTestResult }> {
    return { result: await this.settings.test(this.actor(principal, request)) }
  }

  @RequirePermission('instance.settings.manage')
  @Get('log')
  async log(@Query() query: unknown): Promise<InboundLogPage> {
    const { cursor } = parseBody(logQuery, query)
    const after = cursor === undefined ? undefined : decodeCursor(cursor)
    if (after === null) {
      throw new BadRequestException('Requête invalide.')
    }
    const rows = await this.repo.page(after, LOG_PAGE + 1)
    const entries = rows.slice(0, LOG_PAGE)
    const last = entries.at(-1)

    return {
      entries,
      nextCursor:
        rows.length > LOG_PAGE && last !== undefined
          ? encodeCursor({ createdAt: new Date(last.at), id: last.id })
          : null,
    }
  }

  private actor(principal: Principal, request: Request): SettingsActor {
    return { userId: principal.userId, via: 'admin', ip: originOf(request, this.config).ip }
  }
}
