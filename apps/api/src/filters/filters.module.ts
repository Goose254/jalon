// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { SavedFilterRepo } from './filter.repo.js'
import { FilterService } from './filter.service.js'
import { FiltersController } from './filters.controller.js'
import { FieldsModule } from '../fields/fields.module.js'

@Module({
  imports: [FieldsModule],
  providers: [SavedFilterRepo, FilterService],
  controllers: [FiltersController],
  exports: [SavedFilterRepo],
})
export class FiltersModule {}
