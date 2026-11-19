// -- Imports bibliothèques --
import { Global, Module } from '@nestjs/common'

// -- Imports internes --
import { AdminServiceAccountsController } from './admin-service-accounts.controller.js'
import { DelegationPolicy } from './delegation-policy.js'
import { ServiceAccountGrantsService } from './service-account-grants.service.js'
import { ServiceAccountRepo } from './service-account.repo.js'
import { ServiceAccountService } from './service-account.service.js'
import { AdminApiTokensController } from './tokens/admin-api-tokens.controller.js'
import { ApiTokenAuthenticator } from './tokens/api-token-authenticator.service.js'
import { ApiTokenRepo } from './tokens/api-token.repo.js'
import { ApiTokenService } from './tokens/api-token.service.js'
import { SpacesModule } from '../spaces/spaces.module.js'

/** Comptes de service et jetons d'API ; l'authentificateur de jetons sert le garde de session. */
@Global()
@Module({
  imports: [SpacesModule],
  providers: [
    ServiceAccountRepo,
    DelegationPolicy,
    ServiceAccountService,
    ServiceAccountGrantsService,
    ApiTokenRepo,
    ApiTokenService,
    ApiTokenAuthenticator,
  ],
  controllers: [AdminServiceAccountsController, AdminApiTokensController],
  exports: [ApiTokenAuthenticator, ApiTokenRepo, ServiceAccountRepo],
})
export class ServiceAccountsModule {}
