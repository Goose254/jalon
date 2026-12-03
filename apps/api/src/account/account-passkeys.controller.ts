// -- Imports bibliothèques --
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
} from '@nestjs/common'
import type { PublicKeyCredentialCreationOptionsJSON } from '@simplewebauthn/server'
import type { Request } from 'express'
import { z } from 'zod'

// -- Imports internes --
import { passkeyRenameBody } from './account-profile.schemas.js'
import { AccountSecurityService } from './account-security.service.js'
import { passwordOf, withReauth } from './reauth.schemas.js'
import { AuditService } from '../audit/audit.service.js'
import { originOf, parseBody } from '../auth/request-context.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { registrationBody } from '../credentials/passkey.schemas.js'
import { PasskeyService } from '../credentials/passkey.service.js'
import type { PasskeyView } from '../credentials/passkey.types.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { Authenticated } from '../security/route-markers.js'

const idSchema = z.uuid()
const currentBody = withReauth({})

/**
 * Clés d'accès du compte connecté : liste, ajout, retrait. Chaque requête ne touche que les clés de l'appelant. Retirer
 * une clé déconnecte aussi les assistants du compte : on retire une clé perdue ou volée.
 */
@Controller('account/passkeys')
export class AccountPasskeysController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: Env,
    private readonly passkeys: PasskeyService,
    private readonly audit: AuditService,
    private readonly security: AccountSecurityService,
  ) {}

  @Authenticated()
  @Get()
  list(@CurrentPrincipal() principal: Principal): Promise<PasskeyView[]> {
    return this.passkeys.list(principal.userId)
  }

  @Authenticated()
  @Post('options')
  @HttpCode(200)
  async options(
    @CurrentPrincipal() principal: Principal,
    @Body() body: unknown,
    @Req() request: Request,
  ): Promise<PublicKeyCredentialCreationOptionsJSON> {
    const { user } = await this.security.confirm(
      principal,
      passwordOf(parseBody(currentBody, body)),
      originOf(request, this.config).ip,
      { keep: true },
    )

    return this.passkeys.beginRegistration('account', principal.sessionId, user)
  }

  @Authenticated()
  @Post('verify')
  @HttpCode(201)
  async verify(
    @CurrentPrincipal() principal: Principal,
    @Body() body: unknown,
    @Req() request: Request,
  ): Promise<PasskeyView> {
    const { response, name } = parseBody(registrationBody, body)
    const result = await this.passkeys.finishRegistration(
      'account',
      principal.sessionId,
      principal.userId,
      response,
      name,
    )
    if (!result.ok) {
      await this.audit.record({
        actorId: principal.userId,
        action: 'account.passkey.failure',
        targetType: 'user',
        targetId: principal.userId,
        data: { reason: result.reason },
        ip: originOf(request, this.config).ip,
      })
      if (result.reason === 'duplicate') {
        throw new ConflictException('Clé déjà enregistrée.')
      }
      throw new BadRequestException({ statusCode: 400, message: 'Clé refusée.' })
    }
    // Le geste est accompli : un marqueur encore présent est détruit, et c'est lui qui a servi.
    const via = (await this.security.finishRecent(principal)) ? 'provider' : 'password'
    await this.audit.record({
      actorId: principal.userId,
      action: 'account.passkey.added',
      targetType: 'passkey',
      targetId: result.passkey.id,
      data: { via },
      ip: originOf(request, this.config).ip,
    })

    return result.passkey
  }

  /** Renomme une clé de l'appelant : un nom n'ouvre rien, le mot de passe n'est pas redemandé. */
  @Authenticated()
  @Patch(':id')
  @HttpCode(204)
  async rename(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() request: Request,
  ): Promise<void> {
    if (!idSchema.safeParse(id).success) {
      throw new NotFoundException()
    }
    const { name } = parseBody(passkeyRenameBody, body)
    if (!(await this.passkeys.rename(principal.userId, id, name))) {
      throw new NotFoundException()
    }
    await this.audit.record({
      actorId: principal.userId,
      action: 'account.passkey.renamed',
      targetType: 'passkey',
      targetId: id,
      ip: originOf(request, this.config).ip,
    })
  }

  @Authenticated()
  @Delete(':id')
  @HttpCode(204)
  async remove(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() request: Request,
  ): Promise<void> {
    if (!idSchema.safeParse(id).success) {
      throw new NotFoundException()
    }
    const { means } = await this.security.confirm(
      principal,
      passwordOf(parseBody(currentBody, body)),
      originOf(request, this.config).ip,
    )
    const outcome = await this.passkeys.remove(principal.userId, id)
    if (outcome === 'not_found') {
      throw new NotFoundException()
    }
    if (outcome === 'last_factor') {
      throw new ConflictException({
        statusCode: 409,
        message: 'Le dernier second facteur ne peut pas être retiré.',
      })
    }
    const ip = originOf(request, this.config).ip
    const revokedAssistants = await this.security.revokeAssistants(principal, 'passkey_removed', ip)
    await this.audit.record({
      actorId: principal.userId,
      action: 'account.passkey.removed',
      targetType: 'passkey',
      targetId: id,
      data: { via: means, revokedAssistants },
      ip,
    })
  }
}
