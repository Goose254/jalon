// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { AccountIdentityController } from './account-identity.controller.js'
import { AccountIdentityService } from './account-identity.service.js'
import { AccountPasskeysController } from './account-passkeys.controller.js'
import { AccountSecurityController } from './account-security.controller.js'
import { AccountSecurityService } from './account-security.service.js'
import { AccountSessionsController } from './account-sessions.controller.js'
import { AuthModule } from '../auth/auth.module.js'
import { OidcModule } from '../oidc/oidc.module.js'

@Module({
  imports: [AuthModule, OidcModule],
  controllers: [
    AccountIdentityController,
    AccountPasskeysController,
    AccountSecurityController,
    AccountSessionsController,
  ],
  providers: [AccountSecurityService, AccountIdentityService],
})
export class AccountModule {}
