// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { PageArchiveService } from './page-archive.service.js'
import { PageContentService } from './page-content.service.js'
import { PageDuplicateRepo } from './page-duplicate.repo.js'
import { PageDuplicateService } from './page-duplicate.service.js'
import { PageMoveRepo } from './page-move.repo.js'
import { PageMoveService } from './page-move.service.js'
import { PageOrphanRepo } from './page-orphan.repo.js'
import { PageOrphanService } from './page-orphan.service.js'
import { PageOrphansController } from './page-orphans.controller.js'
import { PageReadRepo } from './page-read.repo.js'
import { PageRestrictionRepo } from './page-restriction.repo.js'
import { PageRestrictionService } from './page-restriction.service.js'
import { PageRestrictionsController } from './page-restrictions.controller.js'
import { PageWriteRepo } from './page-write.repo.js'
import { PageService } from './page.service.js'
import { PagesController } from './pages.controller.js'
import { AttachmentStorageModule } from '../attachments/attachment-storage.module.js'
import { CollabModule } from '../collab/collab.module.js'
import { MarkdownBridgeModule } from '../mcp/markdown-bridge.module.js'

@Module({
  imports: [CollabModule, AttachmentStorageModule, MarkdownBridgeModule],
  providers: [
    PageReadRepo,
    PageWriteRepo,
    PageMoveRepo,
    PageDuplicateRepo,
    PageRestrictionRepo,
    PageOrphanRepo,
    PageService,
    PageContentService,
    PageMoveService,
    PageDuplicateService,
    PageArchiveService,
    PageRestrictionService,
    PageOrphanService,
  ],
  controllers: [PagesController, PageRestrictionsController, PageOrphansController],
  exports: [PageArchiveService, PageService, PageContentService, PageMoveService],
})
export class PagesModule {}
