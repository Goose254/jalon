// -- Imports bibliothèques --
import { NotFoundException, Get, Param } from '@nestjs/common'
import { z } from 'zod'

// -- Imports internes --
import {
  sprintPageSchema,
  sprintSchema,
  toSprint,
  toVersion,
  versionPageSchema,
  versionSchema,
} from './planning.dto.js'
import { resourceId } from '../../admin/admin-params.js'
import { SprintService } from '../../planning/sprints/sprint.service.js'
import { VersionService } from '../../planning/versions/version.service.js'
import { CurrentPrincipal } from '../../security/principal.js'
import type { Principal } from '../../security/principal.js'
import { RequirePermission } from '../../security/route-markers.js'
import { V1Access } from '../core/access.service.js'
import { ApiV1, Operation, V1Query } from '../core/operation.js'
import { paginateList, pagingQuery } from '../core/pagination.js'

const TAG = 'Planning'

const listVersions = {
  id: 'listVersions',
  summary: 'List the versions of a project',
  tag: TAG,
  query: pagingQuery,
  response: versionPageSchema,
  errors: [400, 404],
} as const

const readVersion = {
  id: 'getVersion',
  summary: 'Read a version',
  tag: TAG,
  response: versionSchema,
  errors: [404],
} as const

const listSprints = {
  id: 'listSprints',
  summary: 'List the sprints of a project',
  description: 'Empty when the project does not plan by sprints.',
  tag: TAG,
  query: pagingQuery,
  response: sprintPageSchema,
  errors: [400, 404],
} as const

const readSprint = {
  id: 'getSprint',
  summary: 'Read a sprint',
  tag: TAG,
  response: sprintSchema,
  errors: [404],
} as const

/** Versions et sprints d'un projet : liste et lecture. */
@ApiV1('projects/:project')
export class PlanningController {
  constructor(
    private readonly access: V1Access,
    private readonly versions: VersionService,
    private readonly sprints: SprintService,
  ) {}

  @RequirePermission('project.read', { projectRef: 'params.project' })
  @Operation(listVersions)
  @Get('versions')
  async listVersions(
    @CurrentPrincipal() principal: Principal,
    @Param('project') project: string,
    @V1Query() query: z.infer<typeof pagingQuery>,
  ): Promise<{ items: ReturnType<typeof toVersion>[]; nextCursor: string | null }> {
    const projectId = await this.access.project(principal, project, 'project.read')
    const page = paginateList(
      (await this.versions.list(projectId)).versions,
      query,
      (item) => item.id,
    )

    return { items: page.items.map(toVersion), nextCursor: page.nextCursor }
  }

  @RequirePermission('project.read', { projectRef: 'params.project' })
  @Operation(readVersion)
  @Get('versions/:versionId')
  async getVersion(
    @CurrentPrincipal() principal: Principal,
    @Param('project') project: string,
    @Param('versionId') versionId: string,
  ): Promise<ReturnType<typeof toVersion>> {
    const projectId = await this.access.project(principal, project, 'project.read')
    const id = resourceId(versionId)
    const found = (await this.versions.list(projectId)).versions.find(
      (version) => version.id === id,
    )
    if (found === undefined) {
      throw new NotFoundException()
    }

    return toVersion(found)
  }

  @RequirePermission('project.read', { projectRef: 'params.project' })
  @Operation(listSprints)
  @Get('sprints')
  async listSprints(
    @CurrentPrincipal() principal: Principal,
    @Param('project') project: string,
    @V1Query() query: z.infer<typeof pagingQuery>,
  ): Promise<{ items: ReturnType<typeof toSprint>[]; nextCursor: string | null }> {
    const projectId = await this.access.project(principal, project, 'project.read')
    const page = paginateList(
      (await this.sprints.list(projectId)).sprints,
      query,
      (item) => item.id,
    )

    return { items: page.items.map(toSprint), nextCursor: page.nextCursor }
  }

  @RequirePermission('project.read', { projectRef: 'params.project' })
  @Operation(readSprint)
  @Get('sprints/:sprintId')
  async getSprint(
    @CurrentPrincipal() principal: Principal,
    @Param('project') project: string,
    @Param('sprintId') sprintId: string,
  ): Promise<ReturnType<typeof toSprint>> {
    const projectId = await this.access.project(principal, project, 'project.read')
    const id = resourceId(sprintId)
    const found = (await this.sprints.list(projectId)).sprints.find((sprint) => sprint.id === id)
    if (found === undefined) {
      throw new NotFoundException()
    }

    return toSprint(found)
  }
}
