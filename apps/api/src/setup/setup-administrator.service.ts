// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'
import { z } from 'zod'

// -- Imports internes --
import { SETUP_TOKEN_LIFETIME_MS } from './setup-token.service.js'
import { AuditService } from '../audit/audit.service.js'
import { generateToken, hashToken } from '../crypto/token.js'
import { LanguageService } from '../i18n/language.service.js'
import { SettingRepo } from '../settings/setting.repo.js'

export const administratorBody = z.object({
  email: z.email().max(254),
  displayName: z.string().trim().min(1).max(100),
})

export type AdministratorInput = z.infer<typeof administratorBody>

/**
 * Crée le compte du premier administrateur sous la forme d'une invitation d'administrateur, que la page consomme avec
 * les routes d'invitation et d'enrôlement habituelles : le mot de passe, le second facteur et les codes de secours n'ont
 * qu'une seule implémentation. Une nouvelle invitation révoque la précédente, si bien qu'une seule reste vivante.
 */
@Injectable()
export class SetupAdministratorService {
  constructor(
    private readonly settings: SettingRepo,
    private readonly audit: AuditService,
    private readonly languages: LanguageService,
  ) {}

  /** Le jeton de l'invitation, ou `null` : adresse déjà prise par un compte, ou installation finie entre-temps. */
  async create(input: AdministratorInput, ip: string | null): Promise<string | null> {
    const token = generateToken()
    const now = new Date()
    const created = await this.settings.replaceSetupAdministrator({
      email: input.email.trim().toLowerCase(),
      displayName: input.displayName,
      language: await this.languages.instance(),
      tokenHash: hashToken(token),
      expiresAt: new Date(now.getTime() + SETUP_TOKEN_LIFETIME_MS),
      at: now,
    })
    if (created === null) {
      return null
    }
    await this.audit.record({
      actorId: null,
      action: 'setup.administrator_invited',
      targetType: 'invitation',
      targetId: created.invitationId,
      data: { userId: created.userId },
      ip,
    })

    return token
  }
}
