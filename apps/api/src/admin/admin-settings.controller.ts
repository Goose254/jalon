// -- Imports bibliothèques --
import {
  generalSettingsSchema,
  mailSettingsSchema,
  oidcSettingsSchema,
  settingSchemas,
} from '@jalon/shared'
import type { MailTestResult, OidcTestResult, SettingsView } from '@jalon/shared'
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Post,
  Put,
  Req,
} from '@nestjs/common'
import type { Request } from 'express'
import { z } from 'zod'

// -- Imports internes --
import { originOf, parseBody } from '../auth/request-context.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { UserService } from '../identity/user.service.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'
import { SettingsAdminService } from '../settings/settings-admin.service.js'
import type { SettingsActor } from '../settings/settings-admin.service.js'
import { rethrowSettingsError } from '../settings/settings-errors.js'

const ssoTestBody = z.object({ issuer: settingSchemas['oidc.issuer'].optional() })

/**
 * Réglages de l'instance : lecture, une écriture par section, essais du courrier et de la connexion unique. Aucune
 * réponse ne porte un secret : un secret se lit « posé » ou « non posé », avec sa date.
 */
@Controller('admin/settings')
export class AdminSettingsController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: Env,
    private readonly settings: SettingsAdminService,
    private readonly users: UserService,
  ) {}

  @RequirePermission('instance.settings.manage')
  @Get()
  view(): Promise<SettingsView> {
    return this.settings.view()
  }

  @RequirePermission('instance.settings.manage')
  @Put('general')
  @HttpCode(204)
  async saveGeneral(
    @CurrentPrincipal() principal: Principal,
    @Req() request: Request,
    @Body() body: unknown,
  ): Promise<void> {
    await this.run(() =>
      this.settings.saveGeneral(
        parseBody(generalSettingsSchema, body),
        this.actor(principal, request),
      ),
    )
  }

  @RequirePermission('instance.settings.manage')
  @Put('mail')
  @HttpCode(204)
  async saveMail(
    @CurrentPrincipal() principal: Principal,
    @Req() request: Request,
    @Body() body: unknown,
  ): Promise<void> {
    await this.run(() =>
      this.settings.saveMail(parseBody(mailSettingsSchema, body), this.actor(principal, request)),
    )
  }

  @RequirePermission('instance.settings.manage')
  @Delete('mail')
  @HttpCode(204)
  async clearMail(
    @CurrentPrincipal() principal: Principal,
    @Req() request: Request,
  ): Promise<void> {
    await this.run(() => this.settings.clearMail(this.actor(principal, request)))
  }

  /** Envoie un message d'essai à l'adresse de l'administrateur qui le demande, et rend la classe du résultat. */
  @RequirePermission('instance.settings.manage')
  @Post('mail/test')
  @HttpCode(200)
  async testMail(
    @CurrentPrincipal() principal: Principal,
    @Req() request: Request,
  ): Promise<{ result: MailTestResult }> {
    const user = await this.users.findById(principal.userId)
    if (user === null) {
      throw new NotFoundException()
    }

    return { result: await this.settings.testMail(user.email, this.actor(principal, request)) }
  }

  @RequirePermission('instance.settings.manage')
  @Put('sso')
  @HttpCode(204)
  async saveSso(
    @CurrentPrincipal() principal: Principal,
    @Req() request: Request,
    @Body() body: unknown,
  ): Promise<void> {
    await this.run(() =>
      this.settings.saveSso(parseBody(oidcSettingsSchema, body), this.actor(principal, request)),
    )
  }

  @RequirePermission('instance.settings.manage')
  @Delete('sso')
  @HttpCode(204)
  async clearSso(@CurrentPrincipal() principal: Principal, @Req() request: Request): Promise<void> {
    await this.run(() => this.settings.clearSso(this.actor(principal, request)))
  }

  /** Essaie l'émetteur du corps, ou celui qui est réglé, et rend la classe du résultat. */
  @RequirePermission('instance.settings.manage')
  @Post('sso/test')
  @HttpCode(200)
  async testSso(
    @CurrentPrincipal() principal: Principal,
    @Req() request: Request,
    @Body() body: unknown,
  ): Promise<{ result: OidcTestResult }> {
    const { issuer } = parseBody(ssoTestBody, body ?? {})

    return { result: await this.settings.testSso(issuer, this.actor(principal, request)) }
  }

  private actor(principal: Principal, request: Request): SettingsActor {
    return { userId: principal.userId, via: 'admin', ip: originOf(request, this.config).ip }
  }

  private async run(action: () => Promise<void>): Promise<void> {
    try {
      await action()
    } catch (error) {
      rethrowSettingsError(error)
    }
  }
}
