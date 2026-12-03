// -- Imports bibliothèques --
import { Global, Module } from '@nestjs/common'

// -- Imports internes --
import { AccessRequestRepo } from './access-request.repo.js'
import { AccessRequestService } from './access-request.service.js'
import { ExternalIdentityRepo } from './external-identity.repo.js'
import { InvitationRepo } from './invitation.repo.js'
import { InvitationService } from './invitation.service.js'
import { UserProfileRepo } from './user-profile.repo.js'
import { UserRepo } from './user.repo.js'
import { UserService } from './user.service.js'

@Global()
@Module({
  providers: [
    UserRepo,
    UserProfileRepo,
    UserService,
    ExternalIdentityRepo,
    InvitationRepo,
    InvitationService,
    AccessRequestRepo,
    AccessRequestService,
  ],
  exports: [
    UserRepo,
    UserProfileRepo,
    UserService,
    ExternalIdentityRepo,
    InvitationService,
    AccessRequestService,
  ],
})
export class IdentityModule {}
