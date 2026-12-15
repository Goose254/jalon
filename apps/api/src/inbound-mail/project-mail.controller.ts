// -- Imports bibliothèques --
import { projectMailSettingsSchema } from '@jalon/shared'
import type { ProjectMailView } from '@jalon/shared'
import { Body, Controller, Get, HttpCode, Param, Post, Put } from '@nestjs/common'

// -- Imports internes --
import { ProjectMailService } from './project-mail.service.js'
import { parseBody } from '../auth/request-context.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const

/**
 * Le courriel entrant d'un projet : lecture, réglages et régénération de l'adresse, sous `project.mail.manage`. Ni
 * l'API publique ni le serveur MCP ne les exposent.
 */
@Controller('projects/:projectId/mail')
export class ProjectMailController {
  constructor(private readonly mail: ProjectMailService) {}

  @RequirePermission('project.mail.manage', PROJECT)
  @Get()
  view(@Param('projectId') projectId: string): Promise<ProjectMailView> {
    return this.mail.view(projectId)
  }

  @RequirePermission('project.mail.manage', PROJECT)
  @Put()
  save(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Body() body: unknown,
  ): Promise<ProjectMailView> {
    return this.mail.save(principal, projectId, parseBody(projectMailSettingsSchema, body))
  }

  @RequirePermission('project.mail.manage', PROJECT)
  @Post('regenerate')
  @HttpCode(200)
  regenerate(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
  ): Promise<ProjectMailView> {
    return this.mail.regenerate(principal, projectId)
  }
}
