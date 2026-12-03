// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { AttachmentStorageModule } from './attachment-storage.module.js'
import { AttachmentRepo } from './attachment.repo.js'
import { AttachmentService } from './attachment.service.js'
import { AttachmentsController } from './attachments.controller.js'
import { IssuesModule } from '../issues/issues.module.js'

@Module({
  imports: [IssuesModule, AttachmentStorageModule],
  providers: [AttachmentRepo, AttachmentService],
  controllers: [AttachmentsController],
  exports: [AttachmentService, AttachmentRepo],
})
export class AttachmentsModule {}
