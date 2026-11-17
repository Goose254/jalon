// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { CustomValuesService } from './custom-values.service.js'
import { FieldOptionRepo } from './field-option.repo.js'
import { FieldOptionService } from './field-option.service.js'
import { FieldOptionsController } from './field-options.controller.js'
import { FieldRepo } from './field.repo.js'
import { FieldService } from './field.service.js'
import { FieldsController } from './fields.controller.js'

@Module({
  providers: [FieldRepo, FieldOptionRepo, FieldService, FieldOptionService, CustomValuesService],
  controllers: [FieldsController, FieldOptionsController],
  exports: [CustomValuesService],
})
export class FieldsModule {}
