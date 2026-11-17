// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { DirectoryController } from './directory.controller.js'
import { DirectoryService } from './directory.service.js'

@Module({
  providers: [DirectoryService],
  controllers: [DirectoryController],
})
export class DirectoryModule {}
