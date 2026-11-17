// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { ProjectMemberService } from './project-member.service.js'
import { ProjectMembersController } from './project-members.controller.js'
import { ProjectPeopleRepo } from './project-people.repo.js'
import { ProjectPeopleService } from './project-people.service.js'
import { ProjectRepo } from './project.repo.js'
import { ProjectService } from './project.service.js'
import { ProjectsController } from './projects.controller.js'

@Module({
  providers: [
    ProjectRepo,
    ProjectService,
    ProjectMemberService,
    ProjectPeopleRepo,
    ProjectPeopleService,
  ],
  controllers: [ProjectsController, ProjectMembersController],
  exports: [ProjectRepo],
})
export class ProjectsModule {}
