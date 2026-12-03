// -- Imports bibliothèques --
import { Body, Controller, HttpCode, Param, Post } from '@nestjs/common'

// -- Imports internes --
import { bulkBody } from './bulk.schemas.js'
import type { BulkResult } from './bulk.types.js'
import { IssueBulkService } from './issue-bulk.service.js'
import { parseBody } from '../../auth/request-context.js'
import { CurrentPrincipal } from '../../security/principal.js'
import type { Principal } from '../../security/principal.js'
import { RequirePermission } from '../../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const

/** Action en lot sur les tickets d'un projet. */
@Controller('projects/:projectId/issues/bulk')
export class BulkController {
  constructor(private readonly bulk: IssueBulkService) {}

  // Les droits dépendent de l'action et de chaque ticket : le service les décide, la route n'exige que la lecture.
  @RequirePermission('project.read', PROJECT)
  @Post()
  @HttpCode(200)
  run(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Body() body: unknown,
  ): Promise<BulkResult> {
    return this.bulk.run(principal, projectId, parseBody(bulkBody, body))
  }
}
