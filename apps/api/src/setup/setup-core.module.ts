// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { SetupTokenService } from './setup-token.service.js'

/** Le jeton d'installation seul : la commande d'administration l'emploie sans les routes ni les gardes. */
@Module({
  providers: [SetupTokenService],
  exports: [SetupTokenService],
})
export class SetupCoreModule {}
