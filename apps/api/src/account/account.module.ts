// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { AccountPasskeysController } from './account-passkeys.controller.js'
import { AccountSecurityController } from './account-security.controller.js'
import { AccountSecurityService } from './account-security.service.js'
import { AccountSessionsController } from './account-sessions.controller.js'
import { AuthModule } from '../auth/auth.module.js'

@Module({
  imports: [AuthModule],
  controllers: [AccountPasskeysController, AccountSecurityController, AccountSessionsController],
  providers: [AccountSecurityService],
})
export class AccountModule {}
