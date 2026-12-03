// -- Imports bibliothèques --
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common'

// -- Imports internes --
import { parseListQuery } from './issue-list-query.js'
import { issueNumber } from './issue-params.js'
import { IssueUpdateService } from './issue-update.service.js'
import { IssueViewerService } from './issue-viewer.service.js'
import { createIssueBody, updateIssueBody } from './issue.schemas.js'
import { IssueService } from './issue.service.js'
import type { IssuePage } from './issue.service.js'
import type { IssueView } from './issue.types.js'
import { parseBody } from '../auth/request-context.js'
import { CustomValuesService } from '../fields/custom-values.service.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const

/** Tickets d'un projet : liste, création, lecture, modification et suppression. */
@Controller('projects/:projectId/issues')
export class IssuesController {
  constructor(
    private readonly issues: IssueService,
    private readonly updates: IssueUpdateService,
    private readonly values: CustomValuesService,
    private readonly viewer: IssueViewerService,
  ) {}

  @RequirePermission('project.read', PROJECT)
  @Get()
  async list(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Query() query: unknown,
  ): Promise<IssuePage> {
    const page = await this.issues.list(
      projectId,
      await parseListQuery(query, principal.userId, this.values, projectId),
    )

    return { ...page, issues: await this.viewer.markAll(principal.userId, page.issues) }
  }

  @RequirePermission('issue.create', PROJECT)
  @Post()
  async create(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Body() body: unknown,
  ): Promise<IssueView> {
    const created = await this.issues.create(principal, projectId, parseBody(createIssueBody, body))

    return this.viewer.mark(principal.userId, created)
  }

  @RequirePermission('project.read', PROJECT)
  @Get(':number')
  async get(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('number') number: string,
  ): Promise<IssueView> {
    return this.viewer.mark(
      principal.userId,
      await this.issues.getOrMoved(principal, projectId, issueNumber(number)),
    )
  }

  // Les droits dépendent du ticket et des champs changés : le service les décide, la route n'exige que la lecture.
  @RequirePermission('project.read', PROJECT)
  @Patch(':number')
  async update(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('number') number: string,
    @Body() body: unknown,
  ): Promise<IssueView> {
    const updated = await this.updates.update(
      principal,
      projectId,
      issueNumber(number),
      parseBody(updateIssueBody, body),
    )

    return this.viewer.mark(principal.userId, updated)
  }

  @RequirePermission('issue.delete', PROJECT)
  @Delete(':number')
  @HttpCode(204)
  remove(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('number') number: string,
  ): Promise<void> {
    return this.issues.delete(principal, projectId, issueNumber(number))
  }
}
