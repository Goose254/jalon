// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { SettingsService } from './settings.service.js'

/**
 * L'interrupteur des invités de l'instance, lu à chaque usage. Éteint (le défaut), aucun invité n'est invité ni ne se
 * connecte, aucune session d'invité ne sert et aucun partage ne donne rien.
 */
@Injectable()
export class GuestSwitchService {
  constructor(private readonly settings: SettingsService) {}

  async enabled(): Promise<boolean> {
    return (await this.settings.value('guests.enabled')) === true
  }
}
