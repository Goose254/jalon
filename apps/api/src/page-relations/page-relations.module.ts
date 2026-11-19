// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { PageRelationRepo } from './page-relation.repo.js'
import { PageRelationService } from './page-relation.service.js'
import { PageRelationsController } from './page-relations.controller.js'
import { PagesModule } from '../pages/pages.module.js'
import { ReferencesModule } from '../references/references.module.js'

@Module({
  imports: [PagesModule, ReferencesModule],
  providers: [PageRelationRepo, PageRelationService],
  controllers: [PageRelationsController],
})
export class PageRelationsModule {}
