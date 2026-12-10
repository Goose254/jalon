// -- Imports bibliothèques --
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put } from '@nestjs/common'

// -- Imports internes --
import {
  createRuleBody,
  enabledBody,
  ruleOrderBody,
  updateRuleBody,
} from './automation-rule.schemas.js'
import { AutomationRuleService } from './automation-rule.service.js'
import type { RuleView, RunView } from './automation.types.js'
import { resourceId } from '../admin/admin-params.js'
import { parseBody } from '../auth/request-context.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const

/**
 * Règles d'automatisation d'un projet et leur journal : lecture comme écriture sous `project.automation.manage`. Ni
 * l'API publique ni le serveur MCP ne les exposent.
 */
@Controller('projects/:projectId/automation-rules')
export class AutomationRulesController {
  constructor(private readonly rules: AutomationRuleService) {}

  @RequirePermission('project.automation.manage', PROJECT)
  @Get()
  async list(@Param('projectId') projectId: string): Promise<{ rules: RuleView[] }> {
    return { rules: await this.rules.list(projectId) }
  }

  @RequirePermission('project.automation.manage', PROJECT)
  @Get(':ruleId')
  get(@Param('projectId') projectId: string, @Param('ruleId') ruleId: string): Promise<RuleView> {
    return this.rules.get(projectId, resourceId(ruleId))
  }

  @RequirePermission('project.automation.manage', PROJECT)
  @Get(':ruleId/runs')
  async runs(
    @Param('projectId') projectId: string,
    @Param('ruleId') ruleId: string,
  ): Promise<{ runs: RunView[] }> {
    return { runs: await this.rules.runs(projectId, resourceId(ruleId)) }
  }

  @RequirePermission('project.automation.manage', PROJECT)
  @Post()
  create(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Body() body: unknown,
  ): Promise<RuleView> {
    return this.rules.create(principal, projectId, parseBody(createRuleBody, body))
  }

  @RequirePermission('project.automation.manage', PROJECT)
  @Put('order')
  async reorder(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Body() body: unknown,
  ): Promise<{ rules: RuleView[] }> {
    const { ids } = parseBody(ruleOrderBody, body)

    return { rules: await this.rules.reorder(principal, projectId, ids) }
  }

  @RequirePermission('project.automation.manage', PROJECT)
  @Patch(':ruleId')
  update(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('ruleId') ruleId: string,
    @Body() body: unknown,
  ): Promise<RuleView> {
    return this.rules.update(
      principal,
      projectId,
      resourceId(ruleId),
      parseBody(updateRuleBody, body),
    )
  }

  @RequirePermission('project.automation.manage', PROJECT)
  @Put(':ruleId/enabled')
  setEnabled(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('ruleId') ruleId: string,
    @Body() body: unknown,
  ): Promise<RuleView> {
    const { enabled } = parseBody(enabledBody, body)

    return this.rules.setEnabled(principal, projectId, resourceId(ruleId), enabled)
  }

  @RequirePermission('project.automation.manage', PROJECT)
  @Delete(':ruleId')
  @HttpCode(204)
  remove(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('ruleId') ruleId: string,
  ): Promise<void> {
    return this.rules.remove(principal, projectId, resourceId(ruleId))
  }
}
