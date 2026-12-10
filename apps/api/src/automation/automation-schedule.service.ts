// -- Imports bibliothèques --
import { AUTOMATION_SCHEDULED_TRIGGERS } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { AutomationEngine } from './automation-engine.service.js'
import { AutomationExecutionRepo } from './automation-execution.repo.js'
import { AutomationRuleRepo } from './automation-rule.repo.js'
import { AutomationScheduleRepo } from './automation-schedule.repo.js'
import { RUNS_KEPT_PER_RULE, RUNS_RETENTION_DAYS } from './automation.types.js'

const DAY_MS = 24 * 60 * 60 * 1000
/** Tickets examinés par règle et par passage. */
const PER_RULE = 50
/** Exécutions par passage, toutes règles confondues : le passage suivant reprend la suite. */
const PER_RUN = 500
const PRUNE_BATCH = 500
const PRUNE_ROUNDS = 20

/**
 * Les déclencheurs planifiés (ticket sans changement, échéance) et la purge du journal, appelés par la maintenance.
 * Chaque passage est borné ; un ticket ne déclenche une règle qu'une fois par occurrence, grâce à son repère.
 */
@Injectable()
export class AutomationSchedule {
  constructor(
    private readonly rules: AutomationRuleRepo,
    private readonly candidates: AutomationScheduleRepo,
    private readonly engine: AutomationEngine,
    private readonly executions: AutomationExecutionRepo,
  ) {}

  /** Rend le nombre d'exécutions faites. */
  async run(now: Date): Promise<number> {
    let total = 0
    for (const type of AUTOMATION_SCHEDULED_TRIGGERS) {
      for (const rule of await this.rules.scheduled(type)) {
        const trigger = rule.definition?.trigger
        if (
          rule.definition === null ||
          trigger === undefined ||
          (trigger.type !== 'issue.stale' && trigger.type !== 'issue.due')
        ) {
          continue
        }
        const found = await this.candidates.candidates(
          {
            id: rule.id,
            projectId: rule.projectId,
            trigger,
            conditions: rule.definition.conditions,
          },
          now,
          PER_RULE,
        )
        for (const candidate of found) {
          if (total >= PER_RUN) {
            return total
          }
          if (
            (await this.engine.run(rule, candidate.issueId, candidate.occurrence, true, now)) ===
            'ran'
          ) {
            total += 1
          }
        }
      }
    }

    return total
  }

  /** Purge le journal : plus vieux que la rétention, ou au-delà du nombre gardé par règle. Rend le nombre supprimé. */
  async prune(now: Date): Promise<number> {
    const cutoff = new Date(now.getTime() - RUNS_RETENTION_DAYS * DAY_MS)
    let total = 0
    for (let round = 0; round < PRUNE_ROUNDS; round += 1) {
      const count = await this.executions.prune(cutoff, RUNS_KEPT_PER_RULE, PRUNE_BATCH)
      total += count
      if (count < PRUNE_BATCH) {
        break
      }
    }

    return total
  }
}
