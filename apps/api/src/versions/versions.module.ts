// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { PageVersionRepo } from './page-version.repo.js'
import { PageVersionService } from './page-version.service.js'
import { PageVersionsController } from './page-versions.controller.js'
import { CollabModule } from '../collab/collab.module.js'
import { PagesModule } from '../pages/pages.module.js'

@Module({
  imports: [CollabModule, PagesModule],
  providers: [PageVersionRepo, PageVersionService],
  controllers: [PageVersionsController],
})
export class VersionsModule {}
