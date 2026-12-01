// -- Imports bibliothèques --
import { Get, Param } from '@nestjs/common'
import { z } from 'zod'

// -- Imports internes --
import { projectPageSchema, projectSchema, toProject } from './project.dto.js'
import { ProjectService } from '../../projects/project.service.js'
import { CurrentPrincipal } from '../../security/principal.js'
import type { Principal } from '../../security/principal.js'
import { Authenticated, RequirePermission } from '../../security/route-markers.js'
import { V1Access } from '../core/access.service.js'
import { ApiV1, Operation, V1Query } from '../core/operation.js'
import { paginateList, pagingShape } from '../core/pagination.js'

const TAG = 'Projects'

export const listProjectsQuery = z
  .object({
    archived: z
      .enum(['true', 'false', 'all'])
      .default('false')
      .describe('`false` (default): active projects; `true`: archived ones; `all`: both.'),
    ...pagingShape,
  })
  .strict()

const list = {
  id: 'listProjects',
  summary: 'List projects',
  description: 'Projects the token can read, by key.',
  tag: TAG,
  query: listProjectsQuery,
  response: projectPageSchema,
  errors: [400],
} as const

const read = {
  id: 'getProject',
  summary: 'Read a project',
  description: 'By identifier or by key.',
  tag: TAG,
  response: projectSchema,
  errors: [404],
} as const

/** Projets : liste et lecture, par identifiant ou par clé. */
@ApiV1('projects')
export class V1ProjectsController {
  constructor(
    private readonly access: V1Access,
    private readonly projects: ProjectService,
  ) {}

  @Authenticated()
  @Operation(list)
  @Get()
  async list(
    @CurrentPrincipal() principal: Principal,
    @V1Query() query: z.infer<typeof listProjectsQuery>,
  ): Promise<{ items: ReturnType<typeof toProject>[]; nextCursor: string | null }> {
    const archived = query.archived === 'all' ? undefined : query.archived === 'true'
    const page = paginateList(
      await this.projects.list(principal, archived),
      query,
      (item) => item.key,
    )

    return { items: page.items.map(toProject), nextCursor: page.nextCursor }
  }

  @RequirePermission('project.read', { projectRef: 'params.project' })
  @Operation(read)
  @Get(':project')
  async get(
    @CurrentPrincipal() principal: Principal,
    @Param('project') project: string,
  ): Promise<ReturnType<typeof toProject>> {
    return toProject(
      await this.projects.get(
        principal,
        await this.access.project(principal, project, 'project.read'),
      ),
    )
  }
}
