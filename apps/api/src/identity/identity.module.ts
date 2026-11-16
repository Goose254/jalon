// -- Imports bibliothèques --
import { Global, Module } from '@nestjs/common'

// -- Imports internes --
import { AccessRequestRepo } from './access-request.repo.js'
import { AccessRequestService } from './access-request.service.js'
import { ExternalIdentityRepo } from './external-identity.repo.js'
import { InvitationRepo } from './invitation.repo.js'
import { InvitationService } from './invitation.service.js'
import { UserRepo } from './user.repo.js'
import { UserService } from './user.service.js'

@Global()
@Module({
  providers: [
    UserRepo,
    UserService,
    ExternalIdentityRepo,
    InvitationRepo,
    InvitationService,
    AccessRequestRepo,
    AccessRequestService,
  ],
  exports: [UserRepo, UserService, ExternalIdentityRepo, InvitationService, AccessRequestService],
})
export class IdentityModule {}
