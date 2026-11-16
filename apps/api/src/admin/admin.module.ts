// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { AdminAccessRequestsController } from './admin-access-requests.controller.js'
import { AdminAuditController } from './admin-audit.controller.js'
import { AdminInvitationsController } from './admin-invitations.controller.js'
import { AdminUsersController } from './admin-users.controller.js'
import { AuditReadService } from './audit-read.service.js'
import { UserAdminService } from './user-admin.service.js'

@Module({
  providers: [UserAdminService, AuditReadService],
  controllers: [
    AdminUsersController,
    AdminInvitationsController,
    AdminAccessRequestsController,
    AdminAuditController,
  ],
})
export class AdminModule {}
