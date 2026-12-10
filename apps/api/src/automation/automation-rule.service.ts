// -- Imports bibliothèques --
import { automationRuleRefs, automationRuleSchema } from '@jalon/shared'
import type { AutomationProblem } from '@jalon/shared'
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { AutomationExecutionRepo } from './automation-execution.repo.js'
import { AutomationRuleRepo } from './automation-rule.repo.js'
import type { CreateRuleBody, UpdateRuleBody } from './automation-rule.schemas.js'
import { RUNS_LISTED } from './automation.types.js'
import type { RuleDefinition, RuleRecord, RuleView, RunView } from './automation.types.js'
import { AuditService } from '../audit/audit.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { conflict, conflictWith } from '../authz/conflict.js'
import { IssueRefsService } from '../issues/issue-refs.service.js'

/** Ce que le projet contient au moment du jugement : ses statuts, ses types et les membres déjà vérifiés. */
type ProjectState = {
  statusIds: Set<string>
  typeIds: Set<string>
  readers: Map<string, boolean>
}

const invalid = (): BadRequestException => new BadRequestException('Requête invalide.')

/**
 * Règles d'automatisation d'un projet : lecture, écriture, activation, ordre et journal. Une règle ne désigne que des
 * statuts et des types du projet et des membres qui peuvent y être désignés : vérifié à l'écriture, et revérifié à la
 * lecture, où une référence disparue depuis rend la règle « à corriger ». Chaque écriture a son événement d'audit, sans
 * le texte des commentaires.
 */
@Injectable()
export class AutomationRuleService {
  constructor(
    private readonly rules: AutomationRuleRepo,
    private readonly executions: AutomationExecutionRepo,
    private readonly refs: IssueRefsService,
    private readonly audit: AuditService,
  ) {}

  async list(projectId: string): Promise<RuleView[]> {
    return this.views(projectId, await this.rules.list(projectId))
  }

  async get(projectId: string, id: string): Promise<RuleView> {
    const [view] = await this.views(projectId, [await this.require(projectId, id)])
    if (view === undefined) {
      throw new NotFoundException()
    }

    return view
  }

  async create(caller: AuthzCaller, projectId: string, body: CreateRuleBody): Promise<RuleView> {
    const { name, enabled, ...definition } = body
    await this.assertValid(projectId, definition)
    const created = await this.rules.create(projectId, {
      name,
      enabled: enabled ?? true,
      definition,
    })
    if (created === 'limit_reached') {
      throw conflict('automation_limit')
    }
    await this.record(caller, 'create', created)

    return this.get(projectId, created.id)
  }

  async update(
    caller: AuthzCaller,
    projectId: string,
    id: string,
    body: UpdateRuleBody,
  ): Promise<RuleView> {
    const current = await this.require(projectId, id)
    const touchesDefinition =
      body.trigger !== undefined || body.conditions !== undefined || body.actions !== undefined
    let definition: RuleDefinition | undefined
    if (touchesDefinition) {
      const merged = automationRuleSchema.safeParse({
        name: body.name ?? current.name,
        trigger: body.trigger ?? current.definition?.trigger,
        conditions: body.conditions ?? current.definition?.conditions,
        actions: body.actions ?? current.definition?.actions,
      })
      if (!merged.success) {
        throw invalid()
      }
      const { name: _name, ...rest } = merged.data
      definition = rest
      await this.assertValid(projectId, definition)
    }
    const updated = await this.rules.update(projectId, id, {
      ...(body.name === undefined ? {} : { name: body.name }),
      ...(body.enabled === undefined ? {} : { enabled: body.enabled }),
      ...(body.position === undefined ? {} : { position: body.position }),
      ...(definition === undefined ? {} : { definition }),
    })
    if (updated === null) {
      throw new NotFoundException()
    }
    await this.record(caller, 'update', updated, { fields: Object.keys(body).sort() })

    return this.get(projectId, id)
  }

  async setEnabled(
    caller: AuthzCaller,
    projectId: string,
    id: string,
    enabled: boolean,
  ): Promise<RuleView> {
    const updated = await this.rules.update(projectId, id, { enabled })
    if (updated === null) {
      throw new NotFoundException()
    }
    await this.record(caller, enabled ? 'enable' : 'disable', updated)

    return this.get(projectId, id)
  }

  async reorder(
    caller: AuthzCaller,
    projectId: string,
    ids: readonly string[],
  ): Promise<RuleView[]> {
    const rules = await this.rules.reorder(projectId, ids)
    if (rules === 'bad_order') {
      throw invalid()
    }
    await this.audit.record({
      actorId: caller.userId,
      action: 'automation.update',
      targetType: 'project',
      targetId: projectId,
      data: { projectId, fields: ['order'] },
    })

    return this.views(projectId, rules)
  }

  async remove(caller: AuthzCaller, projectId: string, id: string): Promise<void> {
    const removed = await this.rules.remove(projectId, id)
    if (removed === null) {
      throw new NotFoundException()
    }
    await this.record(caller, 'delete', removed)
  }

  /** Les dernières exécutions de la règle, de la plus récente à la plus ancienne. */
  async runs(projectId: string, id: string): Promise<RunView[]> {
    await this.require(projectId, id)

    return this.executions.runs(id, RUNS_LISTED)
  }

  private async require(projectId: string, id: string): Promise<RuleRecord> {
    const rule = await this.rules.find(projectId, id)
    if (rule === null) {
      throw new NotFoundException()
    }

    return rule
  }

  /** Refuse une règle qui désigne un statut, un type ou un membre que le projet n'offre pas (409, avec les motifs). */
  private async assertValid(projectId: string, definition: RuleDefinition): Promise<void> {
    const problems = await this.problems(definition, await this.state(projectId, definition))
    if (problems.length > 0) {
      throw conflictWith('automation_invalid', { problems })
    }
  }

  private async state(projectId: string, ...definitions: RuleDefinition[]): Promise<ProjectState> {
    const { statusIds, typeIds } = await this.rules.definitions(projectId)
    const userIds = new Set(
      definitions.flatMap((definition) => automationRuleRefs(definition).userIds),
    )
    const readers = new Map<string, boolean>()
    for (const userId of userIds) {
      readers.set(userId, await this.isReader(projectId, userId))
    }

    return { statusIds, typeIds, readers }
  }

  private async isReader(projectId: string, userId: string): Promise<boolean> {
    try {
      await this.refs.assignee(projectId, userId)

      return true
    } catch {
      return false
    }
  }

  private async problems(
    definition: RuleDefinition,
    state: ProjectState,
  ): Promise<AutomationProblem[]> {
    const refs = automationRuleRefs(definition)
    const problems: AutomationProblem[] = []
    if (refs.statusIds.some((statusId) => !state.statusIds.has(statusId))) {
      problems.push('status_missing')
    }
    if (refs.typeIds.some((typeId) => !state.typeIds.has(typeId))) {
      problems.push('type_missing')
    }
    if (refs.userIds.some((userId) => state.readers.get(userId) !== true)) {
      problems.push('member_unavailable')
    }

    return problems
  }

  /** Les règles telles que l'API les sert ; une règle dont la définition ne se relit plus est omise. */
  private async views(projectId: string, records: readonly RuleRecord[]): Promise<RuleView[]> {
    const readable = records.flatMap((record) =>
      record.definition === null ? [] : [{ record, definition: record.definition }],
    )
    const state = await this.state(projectId, ...readable.map(({ definition }) => definition))
    const lastRuns = await this.executions.lastRuns(readable.map(({ record }) => record.id))

    return Promise.all(
      readable.map(async ({ record, definition }) => ({
        id: record.id,
        name: record.name,
        enabled: record.enabled,
        position: record.position,
        ...definition,
        problems: await this.problems(definition, state),
        lastRun: lastRuns.get(record.id) ?? null,
        createdAt: record.createdAt,
        updatedAt: record.updatedAt,
      })),
    )
  }

  /** Événement d'audit d'une règle : son nom et son déclencheur, jamais le texte de ses actions. */
  private record(
    caller: AuthzCaller,
    action: string,
    rule: RuleRecord,
    extra: Record<string, string[]> = {},
  ): Promise<void> {
    return this.audit.record({
      actorId: caller.userId,
      action: `automation.${action}`,
      targetType: 'automation_rule',
      targetId: rule.id,
      data: {
        projectId: rule.projectId,
        name: rule.name,
        trigger: rule.definition?.trigger.type ?? '',
        ...extra,
      },
    })
  }
}
