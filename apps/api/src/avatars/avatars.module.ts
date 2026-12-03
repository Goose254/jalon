// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { AvatarRepo } from './avatar.repo.js'
import { AvatarService } from './avatar.service.js'
import {
  AccountAvatarController,
  AdminAvatarController,
  AvatarFileController,
} from './avatars.controller.js'
import { AttachmentStorageModule } from '../attachments/attachment-storage.module.js'

@Module({
  imports: [AttachmentStorageModule],
  controllers: [AccountAvatarController, AvatarFileController, AdminAvatarController],
  providers: [AvatarRepo, AvatarService],
})
export class AvatarsModule {}
