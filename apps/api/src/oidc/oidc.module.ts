// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { OidcProviderService } from './oidc-provider.service.js'
import { OidcTransactionService } from './oidc-transaction.service.js'

@Module({
  providers: [OidcProviderService, OidcTransactionService],
  exports: [OidcProviderService, OidcTransactionService],
})
export class OidcModule {}
