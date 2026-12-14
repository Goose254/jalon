// -- Imports bibliothèques --
import { DEFAULT_LANGUAGE } from '@jalon/shared'
import type { InstanceInfo } from '@jalon/shared'
import { Controller, Get } from '@nestjs/common'

// -- Imports internes --
import { Public } from '../security/route-markers.js'
import { SettingsService } from '../settings/settings.service.js'
import { SetupStateService } from '../settings/setup-state.service.js'

/** Ce que l'interface lit avant tout le reste : l'instance est-elle installée, comment s'appelle-t-elle, et dans quelle langue. */
@Controller('instance')
export class InstanceController {
  constructor(
    private readonly state: SetupStateService,
    private readonly settings: SettingsService,
  ) {}

  /** Pendant l'installation : un seul booléen, rien de la configuration ni du chemin de l'installation. */
  @Public('EXP-11')
  @Get()
  async info(): Promise<InstanceInfo> {
    if (await this.state.isOpen()) {
      return { configured: false }
    }

    return {
      configured: true,
      name: (await this.settings.value('instance.name')) ?? 'Jalon',
      timezone: (await this.settings.value('instance.timezone')) ?? 'Europe/Paris',
      dateFormat: (await this.settings.value('instance.dateFormat')) ?? 'long',
      language: (await this.settings.value('instance.language')) ?? DEFAULT_LANGUAGE,
    }
  }
}
