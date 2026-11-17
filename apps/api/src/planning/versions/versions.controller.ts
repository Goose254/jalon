// -- Imports bibliothèques --
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common'

// -- Imports internes --
import type { VersionIssuePage } from './version-issues.repo.js'
import {
  createVersionBody,
  releaseVersionBody,
  updateVersionBody,
  versionIssuesQuery,
} from './version.schemas.js'
import { VersionService } from './version.service.js'
import type { VersionSummary, VersionView } from './version.types.js'
import { resourceId } from '../../admin/admin-params.js'
import { parseBody } from '../../auth/request-context.js'
import { CurrentPrincipal } from '../../security/principal.js'
import type { Principal } from '../../security/principal.js'
import { RequirePermission } from '../../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const

/** Les versions d'un projet : leur cycle (à livrer, livrée, archivée), leurs tickets et le résumé de livraison. */
@Controller('projects/:projectId/versions')
export class VersionsController {
  constructor(private readonly versions: VersionService) {}

  @RequirePermission('project.read', PROJECT)
  @Get()
  list(@Param('projectId') projectId: string): Promise<{ versions: VersionView[] }> {
    return this.versions.list(projectId)
  }

  @RequirePermission('project.versions.manage', PROJECT)
  @Post()
  create(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Body() body: unknown,
  ): Promise<VersionView> {
    return this.versions.create(principal, projectId, parseBody(createVersionBody, body))
  }

  @RequirePermission('project.versions.manage', PROJECT)
  @Patch(':versionId')
  update(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('versionId') versionId: string,
    @Body() body: unknown,
  ): Promise<VersionView> {
    return this.versions.update(
      principal,
      projectId,
      resourceId(versionId),
      parseBody(updateVersionBody, body),
    )
  }

  @RequirePermission('project.versions.manage', PROJECT)
  @Post(':versionId/release')
  @HttpCode(200)
  release(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('versionId') versionId: string,
    @Body() body: unknown,
  ): Promise<VersionView> {
    return this.versions.release(
      principal,
      projectId,
      resourceId(versionId),
      parseBody(releaseVersionBody, body),
    )
  }

  @RequirePermission('project.versions.manage', PROJECT)
  @Post(':versionId/archive')
  @HttpCode(200)
  archive(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('versionId') versionId: string,
  ): Promise<VersionView> {
    return this.versions.archive(principal, projectId, resourceId(versionId))
  }

  @RequirePermission('project.versions.manage', PROJECT)
  @Delete(':versionId')
  @HttpCode(204)
  remove(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('versionId') versionId: string,
  ): Promise<void> {
    return this.versions.remove(principal, projectId, resourceId(versionId))
  }

  @RequirePermission('project.read', PROJECT)
  @Get(':versionId/issues')
  issues(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('versionId') versionId: string,
    @Query() query: unknown,
  ): Promise<VersionIssuePage> {
    const { cursor, limit } = parseBody(versionIssuesQuery, query)

    return this.versions.issues(principal, projectId, resourceId(versionId), cursor, limit)
  }

  @RequirePermission('project.read', PROJECT)
  @Get(':versionId/summary')
  summary(
    @Param('projectId') projectId: string,
    @Param('versionId') versionId: string,
  ): Promise<VersionSummary> {
    return this.versions.summary(projectId, resourceId(versionId))
  }
}
