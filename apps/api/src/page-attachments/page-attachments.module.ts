// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { PageAttachmentRepo } from './page-attachment.repo.js'
import { PageAttachmentService } from './page-attachment.service.js'
import { PageAttachmentsController } from './page-attachments.controller.js'
import { AttachmentStorageModule } from '../attachments/attachment-storage.module.js'
import { PagesModule } from '../pages/pages.module.js'

@Module({
  imports: [PagesModule, AttachmentStorageModule],
  providers: [PageAttachmentRepo, PageAttachmentService],
  controllers: [PageAttachmentsController],
})
export class PageAttachmentsModule {}
