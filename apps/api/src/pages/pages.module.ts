// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { PageArchiveService } from './page-archive.service.js'
import { PageContentService } from './page-content.service.js'
import { PageMoveRepo } from './page-move.repo.js'
import { PageMoveService } from './page-move.service.js'
import { PageReadRepo } from './page-read.repo.js'
import { PageRestrictionRepo } from './page-restriction.repo.js'
import { PageRestrictionService } from './page-restriction.service.js'
import { PageRestrictionsController } from './page-restrictions.controller.js'
import { PageWriteRepo } from './page-write.repo.js'
import { PageService } from './page.service.js'
import { PagesController } from './pages.controller.js'
import { CollabModule } from '../collab/collab.module.js'

@Module({
  imports: [CollabModule],
  providers: [
    PageReadRepo,
    PageWriteRepo,
    PageMoveRepo,
    PageRestrictionRepo,
    PageService,
    PageContentService,
    PageMoveService,
    PageArchiveService,
    PageRestrictionService,
  ],
  controllers: [PagesController, PageRestrictionsController],
  exports: [PageArchiveService],
})
export class PagesModule {}
