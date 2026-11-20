// -- Imports bibliothèques --
import type { INestApplicationContext } from '@nestjs/common'

// -- Imports internes --
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { setupLink } from '../setup/setup-bootstrap.service.js'
import { SetupTokenService } from '../setup/setup-token.service.js'

/**
 * Crée un jeton d'installation neuf (l'ancien est invalidé) et affiche l'adresse de la première configuration. Refuse
 * quand l'installation est finie. Renvoie le code de sortie du processus.
 */
export const setupLinkCommand = async (
  app: INestApplicationContext,
  print: (line: string) => void,
): Promise<number> => {
  const issued = await app.get(SetupTokenService).issue()
  if (issued === null) {
    print("Refusé : l'installation est terminée. Un accès perdu se récupère avec admin:invite.")
    return 1
  }
  const config = app.get<Env>(APP_CONFIG)
  print(`Lien : ${setupLink(config.APP_ORIGIN, issued.token)}`)
  print(`Valable jusqu'au ${issued.expiresAt.toISOString()}, une seule installation.`)
  return 0
}
