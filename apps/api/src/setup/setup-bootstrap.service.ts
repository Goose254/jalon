// -- Imports bibliothèques --
import { Inject, Injectable, Logger } from '@nestjs/common'
import type { OnApplicationBootstrap } from '@nestjs/common'

// -- Imports internes --
import { SetupTokenService } from './setup-token.service.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { SetupStateService } from '../settings/setup-state.service.js'

/** Adresse complète de la première configuration : le jeton est dans le fragment, qui n'atteint ni le serveur ni un proxy. */
export const setupLink = (origin: string, token: string): string =>
  `${origin}/installation#${token}`

/**
 * Au démarrage, installation ouverte : en développement un jeton est créé et son adresse journalisée une fois ; en
 * production aucun jeton n'est créé ici, l'installation reste fermée jusqu'à `jalon setup-link`.
 */
@Injectable()
export class SetupBootstrapService implements OnApplicationBootstrap {
  private readonly logger = new Logger('Installation')

  constructor(
    @Inject(APP_CONFIG) private readonly config: Env,
    private readonly state: SetupStateService,
    private readonly tokens: SetupTokenService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (this.config.NODE_ENV === 'test' || !(await this.state.isOpen())) {
      return
    }
    if (this.config.NODE_ENV === 'production') {
      if (!(await this.tokens.hasLive())) {
        this.logger.warn(
          "Instance non installée : lancez `jalon setup-link` (ou la commande setup:link de l'API) pour obtenir l'adresse de la première configuration.",
        )
      }

      return
    }
    const issued = await this.tokens.issue()
    if (issued !== null) {
      this.logger.log(`Première configuration : ${setupLink(this.config.APP_ORIGIN, issued.token)}`)
    }
  }
}
