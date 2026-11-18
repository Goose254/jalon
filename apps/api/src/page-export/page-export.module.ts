// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { PageExportController } from './page-export.controller.js'
import { PageExportService } from './page-export.service.js'
import { PagesModule } from '../pages/pages.module.js'
import { ReferencesModule } from '../references/references.module.js'

@Module({
  imports: [PagesModule, ReferencesModule],
  providers: [PageExportService],
  controllers: [PageExportController],
  exports: [PageExportService],
})
export class PageExportModule {}
