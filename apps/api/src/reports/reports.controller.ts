// -- Imports bibliothèques --
import { Controller, Get, Param, Query } from '@nestjs/common'

// -- Imports internes --
import {
  burndownQuery,
  cycleQuery,
  flowQuery,
  velocityQuery,
  versionReportQuery,
} from './reports.schemas.js'
import { ReportsService } from './reports.service.js'
import type {
  BurndownReport,
  CycleReport,
  FlowReport,
  ReportsIndex,
  VelocityReport,
  VersionReport,
} from './reports.types.js'
import { resourceId } from '../admin/admin-params.js'
import { parseBody } from '../auth/request-context.js'
import { RequirePermission } from '../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const

/** Les rapports d'un projet, tous en lecture : ils suivent la lisibilité du projet. */
@Controller('projects/:projectId/reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @RequirePermission('project.read', PROJECT)
  @Get()
  index(@Param('projectId') projectId: string): Promise<ReportsIndex> {
    return this.reports.readIndex(projectId)
  }

  @RequirePermission('project.read', PROJECT)
  @Get('burndown')
  burndown(
    @Param('projectId') projectId: string,
    @Query() query: unknown,
  ): Promise<BurndownReport> {
    return this.reports.burndown(projectId, parseBody(burndownQuery, query))
  }

  @RequirePermission('project.read', PROJECT)
  @Get('velocity')
  velocity(
    @Param('projectId') projectId: string,
    @Query() query: unknown,
  ): Promise<VelocityReport> {
    return this.reports.velocity(projectId, parseBody(velocityQuery, query))
  }

  @RequirePermission('project.read', PROJECT)
  @Get('cumulative-flow')
  flow(@Param('projectId') projectId: string, @Query() query: unknown): Promise<FlowReport> {
    return this.reports.flow(projectId, parseBody(flowQuery, query))
  }

  @RequirePermission('project.read', PROJECT)
  @Get('cycle-time')
  cycleTime(@Param('projectId') projectId: string, @Query() query: unknown): Promise<CycleReport> {
    return this.reports.cycleTime(projectId, parseBody(cycleQuery, query))
  }

  @RequirePermission('project.read', PROJECT)
  @Get('versions/:versionId')
  version(
    @Param('projectId') projectId: string,
    @Param('versionId') versionId: string,
    @Query() query: unknown,
  ): Promise<VersionReport> {
    return this.reports.version(
      projectId,
      resourceId(versionId),
      parseBody(versionReportQuery, query),
    )
  }
}
