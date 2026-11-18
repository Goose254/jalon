// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { SpaceMemberService } from './space-member.service.js'
import { SpaceMembersController } from './space-members.controller.js'
import { SpaceRepo } from './space.repo.js'
import { SpaceService } from './space.service.js'
import { SpacesController } from './spaces.controller.js'

@Module({
  providers: [SpaceRepo, SpaceService, SpaceMemberService],
  controllers: [SpacesController, SpaceMembersController],
  exports: [SpaceRepo, SpaceService],
})
export class SpacesModule {}
