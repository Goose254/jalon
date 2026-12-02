// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { AdminAccessRequestsController } from './admin-access-requests.controller.js'
import { AdminAssistantsController } from './admin-assistants.controller.js'
import { AdminAuditController } from './admin-audit.controller.js'
import { AdminGrantsController } from './admin-grants.controller.js'
import { AdminGroupsController } from './admin-groups.controller.js'
import { AdminInvitationsController } from './admin-invitations.controller.js'
import { AdminProjectsController } from './admin-projects.controller.js'
import { AdminRolesController } from './admin-roles.controller.js'
import { AdminSettingsController } from './admin-settings.controller.js'
import { AdminSpacesController } from './admin-spaces.controller.js'
import { AdminUsersController } from './admin-users.controller.js'
import { AuditReadService } from './audit-read.service.js'
import { GrantAdminService } from './grant-admin.service.js'
import { GroupAdminService } from './group-admin.service.js'
import { ProjectAdminService } from './project-admin.service.js'
import { RoleAdminService } from './role-admin.service.js'
import { SpaceAdminService } from './space-admin.service.js'
import { UserAdminService } from './user-admin.service.js'
import { ProjectsModule } from '../projects/projects.module.js'
import { SpacesModule } from '../spaces/spaces.module.js'

@Module({
  imports: [ProjectsModule, SpacesModule],
  providers: [
    UserAdminService,
    AuditReadService,
    ProjectAdminService,
    SpaceAdminService,
    RoleAdminService,
    GroupAdminService,
    GrantAdminService,
  ],
  controllers: [
    AdminUsersController,
    AdminAssistantsController,
    AdminInvitationsController,
    AdminAccessRequestsController,
    AdminAuditController,
    AdminProjectsController,
    AdminSpacesController,
    AdminRolesController,
    AdminGroupsController,
    AdminGrantsController,
    AdminSettingsController,
  ],
})
export class AdminModule {}
