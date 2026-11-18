// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { SearchPageRepo } from './search-page.repo.js'
import { SearchController } from './search.controller.js'
import { SearchRepo } from './search.repo.js'
import { SearchService } from './search.service.js'
import { ProjectsModule } from '../projects/projects.module.js'

@Module({
  imports: [ProjectsModule],
  providers: [SearchRepo, SearchPageRepo, SearchService],
  controllers: [SearchController],
  exports: [SearchService],
})
export class SearchModule {}
