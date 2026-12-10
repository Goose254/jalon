// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { BurndownRepo } from './burndown.repo.js'
import { CycleRepo } from './cycle.repo.js'
import { FlowRepo } from './flow.repo.js'
import { ProjectOverviewController } from './overview.controller.js'
import { ProjectOverviewRepo } from './overview.repo.js'
import { ReportCache } from './report-cache.js'
import { ReportsIndexRepo } from './reports-index.repo.js'
import { ReportsController } from './reports.controller.js'
import { ReportsService } from './reports.service.js'
import { VelocityRepo } from './velocity.repo.js'
import { VersionReportRepo } from './version-report.repo.js'

/**
 * Rapports d'un projet : burndown, vélocité, flux cumulé, durée de traitement et avancement d'une version, et le
 * tableau de bord de son aperçu.
 */
@Module({
  providers: [
    ReportsIndexRepo,
    BurndownRepo,
    VelocityRepo,
    FlowRepo,
    CycleRepo,
    VersionReportRepo,
    ProjectOverviewRepo,
    ReportCache,
    ReportsService,
  ],
  controllers: [ReportsController, ProjectOverviewController],
})
export class ReportsModule {}
