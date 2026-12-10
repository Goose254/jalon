// -- Imports bibliothèques --
import type { AutomationTrigger, AutomationTriggerType } from '@jalon/shared'
import { Injectable } from '@nestjs/common'
import type { OnModuleInit } from '@nestjs/common'

// -- Imports internes --
import { AutomationEngine } from './automation-engine.service.js'
import { AutomationRuleRepo } from './automation-rule.repo.js'
import type { DomainEvent } from '../domain-events/domain-event.types.js'
import { IssueRepo } from '../issues/issue.repo.js'
import { OutboxDispatcher } from '../outbox/outbox-dispatcher.service.js'
import type { OutboxMeta } from '../outbox/outbox.types.js'

type IssueEvent = Extract<DomainEvent, { issue: unknown }>

/** Les déclencheurs qu'un événement peut toucher ; `subtasks.done` se vérifie ensuite sur le parent. */
const triggersOf = (event: IssueEvent): AutomationTriggerType[] => {
  switch (event.name) {
    case 'issue.created':
      return ['issue.created']
    case 'issue.transitioned':
      return event.issue.status.category === 'done'
        ? ['issue.transitioned', 'subtasks.done']
        : ['issue.transitioned']
    case 'issue.updated':
      return event.changedFields.includes('assignee') ? ['issue.assigned'] : []
    default:
      return []
  }
}

/** Vrai quand le passage décrit par l'événement correspond au statut ou à la catégorie que la règle attend. */
const transitionMatches = (trigger: AutomationTrigger, event: IssueEvent): boolean =>
  trigger.type !== 'issue.transitioned' ||
  (event.name === 'issue.transitioned' &&
    (trigger.toStatusId === null || trigger.toStatusId === event.issue.status.id) &&
    (trigger.toCategory === null || trigger.toCategory === event.issue.status.category))

/**
 * L'écouteur des règles : chaque ligne de l'outbox qui touche un ticket fait tourner les règles actives du projet dont
 * le déclencheur correspond. Hors de la requête qui a fait le changement : une règle lente ou en échec ne le retarde
 * ni ne l'annule. Un événement qui vient d'une règle n'en déclenche aucune autre. L'occurrence d'une exécution est la
 * ligne de l'outbox : une seconde remise ne refait rien.
 */
@Injectable()
export class AutomationListener implements OnModuleInit {
  constructor(
    private readonly outbox: OutboxDispatcher,
    private readonly rules: AutomationRuleRepo,
    private readonly engine: AutomationEngine,
    private readonly issues: IssueRepo,
  ) {}

  onModuleInit(): void {
    this.outbox.register((event, meta) => this.handle(event, meta))
  }

  async handle(event: DomainEvent, meta: OutboxMeta, now: Date = new Date()): Promise<void> {
    if (!('issue' in event) || event.origin !== undefined) {
      return
    }
    const triggers = triggersOf(event)
    if (triggers.length === 0) {
      return
    }
    const rules = await this.rules.enabledFor(event.projectId, triggers)
    if (rules.length === 0) {
      return
    }
    const occurrence = `event:${meta.id}`
    let parentId: string | null | undefined
    for (const rule of rules) {
      const trigger = rule.definition?.trigger
      if (trigger === undefined || !transitionMatches(trigger, event)) {
        continue
      }
      if (trigger.type === 'subtasks.done') {
        parentId ??= await this.finishedParent(event.projectId, event.issue.id)
        if (parentId !== null) {
          await this.engine.run(rule, parentId, occurrence, false, now)
        }
        continue
      }
      await this.engine.run(rule, event.issue.id, occurrence, false, now)
    }
  }

  /** Le parent de la sous-tâche quand plus aucune de ses sous-tâches n'est ouverte ; `null` sinon. */
  private async finishedParent(projectId: string, issueId: string): Promise<string | null> {
    const issue = await this.issues.findById(projectId, issueId)
    if (issue === null || !issue.type.isSubtask || issue.parent === null) {
      return null
    }
    const open = await this.issues.openSubtasks(projectId, issue.parent.id)

    return open.length === 0 ? issue.parent.id : null
  }
}
