// -- Imports bibliothèques --
import { Injectable, Logger } from '@nestjs/common'

// -- Imports internes --
import { AutomationActions } from './automation-actions.service.js'
import { conditionsHold } from './automation-conditions.js'
import { AutomationExecutionRepo } from './automation-execution.repo.js'
import type { Claim } from './automation-execution.repo.js'
import { AUTOMATION_RATE_PER_MINUTE } from './automation.types.js'
import type { RuleRecord } from './automation.types.js'
import { IssueRepo } from '../issues/issue.repo.js'
import { ValkeyService } from '../valkey/valkey.service.js'

const MINUTE_MS = 60_000

const rateKey = (projectId: string, now: Date): string =>
  `jalon:automation:rate:${projectId}:${String(Math.floor(now.getTime() / MINUTE_MS))}`

/** Ce qu'une demande d'exécution a donné. */
export type EngineOutcome = 'ran' | 'skipped' | 'dropped' | 'already_done'

/**
 * Exécute une règle sur un ticket pour une occurrence de son déclencheur. Un ticket archivé, absent du projet de la
 * règle ou qui ne remplit pas les conditions est passé sans trace ; au-delà du débit permis au projet, l'exécution est
 * abandonnée et le premier abandon de la minute est noté. L'exécution se réserve avant ses actions, qui s'enchaînent
 * dans l'ordre : la première qui échoue arrête les suivantes et son motif va au journal.
 */
@Injectable()
export class AutomationEngine {
  private readonly logger = new Logger(AutomationEngine.name)

  constructor(
    private readonly issues: IssueRepo,
    private readonly executions: AutomationExecutionRepo,
    private readonly actions: AutomationActions,
    private readonly valkey: ValkeyService,
  ) {}

  async run(
    rule: RuleRecord,
    issueId: string,
    occurrence: string,
    marks: boolean,
    now: Date = new Date(),
  ): Promise<EngineOutcome> {
    if (rule.definition === null) {
      return 'skipped'
    }
    const issue = await this.issues.findById(rule.projectId, issueId)
    if (issue === null || issue.archivedAt !== null) {
      return 'skipped'
    }
    if (!conditionsHold(rule.definition.conditions, issue)) {
      return 'skipped'
    }
    const claim: Claim = {
      ruleId: rule.id,
      issue: { id: issue.id, key: issue.key },
      occurrence,
      marks,
    }
    const count = await this.count(rule.projectId, now)
    if (count > AUTOMATION_RATE_PER_MINUTE) {
      if (count === AUTOMATION_RATE_PER_MINUTE + 1) {
        this.logger.warn(
          `Automation rate reached for project ${rule.projectId}: executions dropped`,
        )
        await this.executions.record(claim, 'rate_limited')
      }

      return 'dropped'
    }
    const executionId = await this.executions.claim(claim)
    if (executionId === null) {
      return 'already_done'
    }
    const acting = { id: rule.id, name: rule.name, projectId: rule.projectId }
    for (const action of rule.definition.actions) {
      let result
      try {
        result = await this.actions.run(acting, action, issue.id, now)
      } catch {
        this.logger.warn(`Automation rule ${rule.id} failed on action ${action.type}`)
        result = { ok: false, reason: 'error' } as const
      }
      if (!result.ok) {
        await this.executions.finish(executionId, 'failed', result.reason)

        return 'ran'
      }
    }
    await this.executions.finish(executionId, 'ok', null)

    return 'ran'
  }

  /** Compte l'exécution dans la minute courante du projet ; rend le total de la minute. */
  private async count(projectId: string, now: Date): Promise<number> {
    const key = rateKey(projectId, now)
    const results = await this.valkey.client
      .multi()
      .incr(key)
      .pexpire(key, 2 * MINUTE_MS, 'NX')
      .exec()

    return Number(results?.[0]?.[1] ?? 0)
  }
}
