// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { LinkRepo } from './link.repo.js'
import { LinkService } from './link.service.js'
import { LinksController } from './links.controller.js'
import { IssuesModule } from '../issues/issues.module.js'

@Module({
  imports: [IssuesModule],
  providers: [LinkRepo, LinkService],
  controllers: [LinksController],
  exports: [LinkRepo, LinkService],
})
export class LinksModule {}
