// -- Imports bibliothèques --
import { Global, Module } from '@nestjs/common'

// -- Imports internes --
import { RecentAuthService } from './recent-auth.service.js'
import { SessionService } from './session.service.js'

@Global()
@Module({
  providers: [SessionService, RecentAuthService],
  exports: [SessionService, RecentAuthService],
})
export class SessionModule {}
