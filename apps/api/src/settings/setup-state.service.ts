// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { SETUP_COMPLETED_KEY, SettingRepo } from './setting.repo.js'
import { UserService } from '../identity/user.service.js'

/** Durée pendant laquelle « ouverte » est gardé : un administrateur qui apparaît ferme l'installation à la prochaine lecture. */
const OPEN_CACHE_MS = 2000

/**
 * L'installation est ouverte tant qu'aucune fin n'est enregistrée ET qu'aucun administrateur actif n'existe. L'état se
 * calcule dans la base, jamais depuis un drapeau qu'on pourrait poser. Dès qu'un administrateur actif est vu, la fin est
 * enregistrée : supprimer ou désactiver les administrateurs plus tard ne rouvre rien (une instance sans administrateur
 * se récupère par la commande `admin:invite`). Une fois fermée, elle le reste pour la vie du processus sans relire.
 */
@Injectable()
export class SetupStateService {
  private closed = false
  private openAt = 0

  constructor(
    private readonly repo: SettingRepo,
    private readonly users: UserService,
  ) {}

  async isOpen(): Promise<boolean> {
    if (this.closed) {
      return false
    }
    const now = Date.now()
    if (now - this.openAt < OPEN_CACHE_MS) {
      return true
    }
    if ((await this.repo.find(SETUP_COMPLETED_KEY)) !== null) {
      this.closed = true

      return false
    }
    if (await this.users.hasActiveInstanceAdmin()) {
      await this.markCompleted()

      return false
    }
    this.openAt = now

    return true
  }

  /** Enregistre la fin de l'installation (une seule fois) et ferme pour de bon. */
  async markCompleted(at: Date = new Date()): Promise<void> {
    await this.repo.createIfAbsent(SETUP_COMPLETED_KEY, at.toISOString(), at)
    this.closed = true
  }

  /** Ferme sans écrire : la fin vient d'être posée par l'activation d'un administrateur. */
  noteClosed(): void {
    this.closed = true
  }
}
