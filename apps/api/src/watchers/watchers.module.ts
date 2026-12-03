// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { WatcherRepo } from './watcher.repo.js'
import { WatcherService } from './watcher.service.js'
import { WatchersController } from './watchers.controller.js'
import { IssuesModule } from '../issues/issues.module.js'

@Module({
  imports: [IssuesModule],
  providers: [WatcherRepo, WatcherService],
  controllers: [WatchersController],
  exports: [WatcherRepo, WatcherService],
})
export class WatchersModule {}
