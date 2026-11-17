// -- Imports bibliothèques --
import { Controller, Get, Param } from '@nestjs/common'

// -- Imports internes --
import { DevelopmentService } from './development.service.js'
import type { DevelopmentView } from './development.types.js'
import { issueNumber } from '../../issues/issue-params.js'
import { RequirePermission } from '../../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const

/** Le panneau de développement d'un ticket : visible de quiconque lit le projet. */
@Controller('projects/:projectId/issues/:number/development')
export class DevelopmentController {
  constructor(private readonly development: DevelopmentService) {}

  @RequirePermission('project.read', PROJECT)
  @Get()
  read(
    @Param('projectId') projectId: string,
    @Param('number') number: string,
  ): Promise<DevelopmentView> {
    return this.development.forIssue(projectId, issueNumber(number))
  }
}
