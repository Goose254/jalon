// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { AccountConnectionsController } from './account-connections.controller.js'
import { AuthorizationStore } from './authorization-store.js'
import { ConsentController } from './consent.controller.js'
import { ConsentService } from './consent.service.js'
import { OAuthClientRepo } from './oauth-client.repo.js'
import { OAuthEndpointsController } from './oauth-endpoints.controller.js'
import { RefreshRetryStore } from './refresh-retry.store.js'
import { RevocationEndpoint } from './revocation-endpoint.js'
import { TokenService } from './token.service.js'
import { WellKnownController } from './well-known.controller.js'

/**
 * Le serveur d'autorisation des connexions d'assistants au serveur MCP : découverte, inscription, autorisation et
 * consentement, jetons, révocation, et la liste des connexions de la personne.
 */
@Module({
  providers: [
    AuthorizationStore,
    OAuthClientRepo,
    TokenService,
    ConsentService,
    RevocationEndpoint,
    RefreshRetryStore,
  ],
  controllers: [
    WellKnownController,
    OAuthEndpointsController,
    ConsentController,
    AccountConnectionsController,
  ],
})
export class OAuthModule {}
