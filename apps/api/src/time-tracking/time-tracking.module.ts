// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { TimeReportController } from './time-report.controller.js'
import { TimeReportRepo } from './time-report.repo.js'
import { TimeReportService } from './time-report.service.js'
import { WorkLogRepo } from './work-log.repo.js'
import { WorkLogService } from './work-log.service.js'
import { WorkLogsController } from './work-logs.controller.js'

/** Suivi du temps par projet : saisies et estimation d'un ticket, rapport et export du projet. */
@Module({
  providers: [WorkLogRepo, WorkLogService, TimeReportRepo, TimeReportService],
  controllers: [WorkLogsController, TimeReportController],
  exports: [WorkLogService],
})
export class TimeTrackingModule {}
