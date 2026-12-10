// -- Imports bibliothèques --
import { Controller, Get, Param } from '@nestjs/common'

// -- Imports internes --
import type { ProjectOverview } from './overview.types.js'
import { ReportsService } from './reports.service.js'
import { RequirePermission } from '../security/route-markers.js'

/** Le tableau de bord de l'aperçu d'un projet : il suit la lecture des tickets, donc celle du projet. */
@Controller('projects/:projectId/overview')
export class ProjectOverviewController {
  constructor(private readonly reports: ReportsService) {}

  @RequirePermission('project.read', { project: 'params.projectId' })
  @Get()
  read(@Param('projectId') projectId: string): Promise<ProjectOverview> {
    return this.reports.overview(projectId)
  }
}
