// -- Imports bibliothèques --
import { Controller, Get, Param } from '@nestjs/common'

// -- Imports internes --
import { EpicRepo } from './epic.repo.js'
import type { EpicPage, RoadmapView } from './epic.types.js'
import { RoadmapService } from './roadmap.service.js'
import { RequirePermission } from '../../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const

/** Les epics du projet avec leur avancement, et la feuille de route (epics et versions datés). */
@Controller('projects/:projectId')
export class EpicsController {
  constructor(
    private readonly epics: EpicRepo,
    private readonly roadmap: RoadmapService,
  ) {}

  @RequirePermission('project.read', PROJECT)
  @Get('epics')
  list(@Param('projectId') projectId: string): Promise<EpicPage> {
    return this.epics.list(projectId)
  }

  @RequirePermission('project.read', PROJECT)
  @Get('roadmap')
  read(@Param('projectId') projectId: string): Promise<RoadmapView> {
    return this.roadmap.read(projectId)
  }
}
