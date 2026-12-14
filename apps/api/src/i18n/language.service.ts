// -- Imports bibliothèques --
import { DEFAULT_LANGUAGE } from '@jalon/shared'
import type { Language } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { messagesFor } from './messages.js'
import type { Messages } from './messages.js'
import { UserProfileRepo } from '../identity/user-profile.repo.js'
import { SettingsService } from '../settings/settings.service.js'

/** Langue des textes que le serveur écrit pour un appelant : la sienne, ou celle de l'instance pour un compte de service. */
@Injectable()
export class LanguageService {
  constructor(
    private readonly profiles: UserProfileRepo,
    private readonly settings: SettingsService,
  ) {}

  /** Langue par défaut de l'instance : celle des nouveaux comptes et des écrans hors connexion. */
  async instance(): Promise<Language> {
    return (await this.settings.value('instance.language')) ?? DEFAULT_LANGUAGE
  }

  /** Langue d'un compte ; un compte qui n'est pas une personne prend celle de l'instance. */
  async of(userId: string): Promise<Language> {
    return (await this.profiles.findPreferences(userId))?.language ?? (await this.instance())
  }

  /** Catalogue des textes d'un compte. */
  async messagesOf(userId: string): Promise<Messages> {
    return messagesFor(await this.of(userId))
  }
}
