// -- Imports bibliothèques --
import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common'

// -- Imports internes --
import { createProjectBody, listProjectsQuery, updateProjectBody } from './project.schemas.js'
import { ProjectService } from './project.service.js'
import type { ProjectView } from './project.types.js'
import { parseBody } from '../auth/request-context.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { Authenticated, RequirePermission } from '../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const

/** Projets : création, liste bornée par les droits de l'appelant, lecture, réglages, archivage. */
@Controller('projects')
export class ProjectsController {
  constructor(private readonly projects: ProjectService) {}

  @RequirePermission('instance.projects.create')
  @Post()
  create(@CurrentPrincipal() principal: Principal, @Body() body: unknown): Promise<ProjectView> {
    return this.projects.create(principal, parseBody(createProjectBody, body))
  }

  @Authenticated()
  @Get()
  async list(
    @CurrentPrincipal() principal: Principal,
    @Query() query: unknown,
  ): Promise<{ projects: ProjectView[] }> {
    const { archived } = parseBody(listProjectsQuery, query)
    const filter = archived === 'all' ? undefined : archived === 'true'

    return { projects: await this.projects.list(principal, filter) }
  }

  @RequirePermission('project.read', PROJECT)
  @Get(':projectId')
  get(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
  ): Promise<ProjectView> {
    return this.projects.get(principal, projectId)
  }

  @RequirePermission('project.settings.manage', PROJECT)
  @Patch(':projectId')
  update(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Body() body: unknown,
  ): Promise<ProjectView> {
    return this.projects.update(principal, projectId, parseBody(updateProjectBody, body))
  }

  @RequirePermission('project.archive', PROJECT)
  @Post(':projectId/archive')
  @HttpCode(200)
  archive(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
  ): Promise<ProjectView> {
    return this.projects.setArchived(principal, projectId, true)
  }

  @RequirePermission('project.archive', PROJECT)
  @Post(':projectId/restore')
  @HttpCode(200)
  restore(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
  ): Promise<ProjectView> {
    return this.projects.setArchived(principal, projectId, false)
  }
}
