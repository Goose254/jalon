// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { ReferenceRepo } from './reference.repo.js'
import { ReferenceService } from './reference.service.js'
import { ReferencesController } from './references.controller.js'
import { IssuesModule } from '../issues/issues.module.js'

@Module({
  imports: [IssuesModule],
  providers: [ReferenceRepo, ReferenceService],
  controllers: [ReferencesController],
  exports: [ReferenceService, ReferenceRepo],
})
export class ReferencesModule {}
