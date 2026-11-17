// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { SearchController } from './search.controller.js'
import { SearchRepo } from './search.repo.js'
import { SearchService } from './search.service.js'
import { ProjectsModule } from '../projects/projects.module.js'

@Module({
  imports: [ProjectsModule],
  providers: [SearchRepo, SearchService],
  controllers: [SearchController],
})
export class SearchModule {}
