// -- Imports bibliothèques --
import { Global, Module } from '@nestjs/common'

// -- Imports internes --
import { SettingRepo } from './setting.repo.js'
import { SettingsAdminService } from './settings-admin.service.js'
import { SettingsService } from './settings.service.js'
import { SetupStateService } from './setup-state.service.js'
import { OidcModule } from '../oidc/oidc.module.js'

@Global()
@Module({
  imports: [OidcModule],
  providers: [SettingRepo, SettingsService, SetupStateService, SettingsAdminService],
  exports: [SettingRepo, SettingsService, SetupStateService, SettingsAdminService],
})
export class SettingsModule {}
