// -- Imports bibliothèques --
import { Global, Module } from '@nestjs/common'

// -- Imports internes --
import { AuthzRepo } from './authz.repo.js'
import { AuthzService } from './authz.service.js'
import { BindingRepo } from './binding.repo.js'
import { GrantPolicy } from './grant-policy.js'
import { GroupRepo } from './group.repo.js'
import { RoleRepo } from './role.repo.js'
import { SnapshotCache } from './snapshot.cache.js'
import { SpaceAccessRepo } from './space-access.repo.js'

@Global()
@Module({
  providers: [
    AuthzRepo,
    RoleRepo,
    BindingRepo,
    GroupRepo,
    SnapshotCache,
    SpaceAccessRepo,
    AuthzService,
    GrantPolicy,
  ],
  exports: [AuthzService, AuthzRepo, RoleRepo, BindingRepo, GroupRepo, GrantPolicy],
})
export class AuthzModule {}
