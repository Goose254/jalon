// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { InstanceController } from './instance.controller.js'
import { SetupAdministratorService } from './setup-administrator.service.js'
import { SetupBootstrapService } from './setup-bootstrap.service.js'
import { SetupChecksService } from './setup-checks.service.js'
import { SetupCoreModule } from './setup-core.module.js'
import { SetupController } from './setup.controller.js'
import { SetupGuard } from './setup.guard.js'
import { AuthModule } from '../auth/auth.module.js'

@Module({
  imports: [AuthModule, SetupCoreModule],
  controllers: [InstanceController, SetupController],
  providers: [SetupGuard, SetupChecksService, SetupAdministratorService, SetupBootstrapService],
})
export class SetupModule {}
