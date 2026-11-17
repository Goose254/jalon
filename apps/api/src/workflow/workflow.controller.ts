// -- Imports bibliothèques --
import { Controller, Get, Param } from '@nestjs/common'

// -- Imports internes --
import { WorkflowService } from './workflow.service.js'
import type { WorkflowView } from './workflow.types.js'
import { RequirePermission } from '../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const

/** Le workflow d'un projet en lecture : types, statuts et transitions. */
@Controller('projects/:projectId/workflow')
export class WorkflowController {
  constructor(private readonly workflow: WorkflowService) {}

  @RequirePermission('project.read', PROJECT)
  @Get()
  get(@Param('projectId') projectId: string): Promise<WorkflowView> {
    return this.workflow.get(projectId)
  }
}
