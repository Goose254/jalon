// -- Imports bibliothèques --
import { DEFAULT_LANGUAGE, mailSettingsSchema, generalSettingsSchema } from '@jalon/shared'
import type { DateFormat, MailTestResult, SetupState } from '@jalon/shared'
import {
  Body,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  Inject,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common'
import type { Request } from 'express'
import { z } from 'zod'

// -- Imports internes --
import { SetupAdministratorService, administratorBody } from './setup-administrator.service.js'
import { SetupChecksService } from './setup-checks.service.js'
import { SetupGuard } from './setup.guard.js'
import { originOf, parseBody } from '../auth/request-context.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { MailConfigService } from '../mail/mail-config.service.js'
import { Public } from '../security/route-markers.js'
import { SETUP_ADMIN_KEY, SettingRepo } from '../settings/setting.repo.js'
import { SettingsAdminService } from '../settings/settings-admin.service.js'
import type { SettingsActor } from '../settings/settings-admin.service.js'
import { rethrowSettingsError } from '../settings/settings-errors.js'
import { SettingsService } from '../settings/settings.service.js'

const testBody = z.object({ to: z.email().max(254) })

/**
 * Installation de l'instance. Ces routes sont ouvertes par nécessité mais n'existent que pendant l'installation : le
 * garde répond 404 quand elle est finie, et sans le jeton de l'installateur. Elles ne font que préparer ; le mot de
 * passe, le second facteur et la fin de l'installation passent par les routes d'invitation et d'enrôlement.
 */
@Controller('setup')
@UseGuards(SetupGuard)
export class SetupController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: Env,
    private readonly checks: SetupChecksService,
    private readonly settings: SettingsService,
    private readonly admin: SettingsAdminService,
    private readonly mail: MailConfigService,
    private readonly repo: SettingRepo,
    private readonly administrators: SetupAdministratorService,
  ) {}

  /** Diagnostics et avancement, pour que la page reprenne là où elle en était. */
  @Public('EXP-12')
  @Get('state')
  async state(): Promise<SetupState> {
    const name = await this.settings.resolve('instance.name')
    const timezone = await this.settings.resolve('instance.timezone')
    const dateFormat = await this.settings.resolve('instance.dateFormat')
    const language = await this.settings.value('instance.language')

    return {
      checks: await this.checks.run(),
      serverTime: new Date().toISOString(),
      appOrigin: this.config.APP_ORIGIN,
      instance: {
        name: name.value ?? 'Jalon',
        timezone: timezone.value ?? 'Europe/Paris',
        dateFormat: (dateFormat.value ?? 'long') as DateFormat,
        language: language ?? DEFAULT_LANGUAGE,
        saved: name.source === 'database',
      },
      mail: {
        configured: (await this.mail.route()) !== null,
        fromEnvironment: this.settings.isLocked('mail.host'),
      },
      administratorPending: (await this.repo.find(SETUP_ADMIN_KEY)) !== null,
    }
  }

  @Public('EXP-12')
  @Put('instance')
  @HttpCode(204)
  async saveInstance(@Req() request: Request, @Body() body: unknown): Promise<void> {
    await this.run(() =>
      this.admin.saveGeneral(parseBody(generalSettingsSchema, body), this.actor(request)),
    )
  }

  @Public('EXP-12')
  @Put('mail')
  @HttpCode(204)
  async saveMail(@Req() request: Request, @Body() body: unknown): Promise<void> {
    await this.run(() =>
      this.admin.saveMail(parseBody(mailSettingsSchema, body), this.actor(request)),
    )
  }

  /** Message d'essai à l'adresse que tape l'installateur ; seule la classe du résultat revient. */
  @Public('EXP-12')
  @Post('mail/test')
  @HttpCode(200)
  async testMail(
    @Req() request: Request,
    @Body() body: unknown,
  ): Promise<{ result: MailTestResult }> {
    const { to } = parseBody(testBody, body)

    return { result: await this.admin.testMail(to, this.actor(request)) }
  }

  /** Crée le premier administrateur et rend le jeton de son invitation, que la page consomme tout de suite. */
  @Public('EXP-12')
  @Post('administrator')
  @HttpCode(200)
  async createAdministrator(
    @Req() request: Request,
    @Body() body: unknown,
  ): Promise<{ invitationToken: string }> {
    const token = await this.administrators.create(
      parseBody(administratorBody, body),
      originOf(request, this.config).ip,
    )
    if (token === null) {
      throw new ConflictException({
        statusCode: 409,
        message: 'Adresse déjà utilisée.',
        reason: 'address_taken',
      })
    }

    return { invitationToken: token }
  }

  private actor(request: Request): SettingsActor {
    return { userId: null, via: 'setup', ip: originOf(request, this.config).ip }
  }

  private async run(action: () => Promise<void>): Promise<void> {
    try {
      await action()
    } catch (error) {
      rethrowSettingsError(error)
    }
  }
}
