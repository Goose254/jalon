// -- Imports bibliothèques --
import type { GitlabAutomationTrigger } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { AutomationRepo } from './automation.repo.js'
import { matchesBranchPattern } from './glob.js'
import { IssueTransitionService } from '../../issues/issue-transition.service.js'
import { onOrigin } from '../client/origin.js'
import type { EventContext, MergeRequestAction, MergeRequestEvent } from '../events/event-types.js'

const TRIGGERS: Partial<Record<MergeRequestAction, GitlabAutomationTrigger>> = {
  open: 'merge_request_opened',
  reopen: 'merge_request_opened',
  merge: 'merge_request_merged',
  close: 'merge_request_closed',
}

const TITLE_MAX = 200

/**
 * Applique les règles d'un lien à une demande de fusion. La règle est l'autorisation : les ticket passent par la
 * machinerie de transition avec un auteur système, sans les limites de rôle de la transition. Un ticket bouge au plus une
 * fois par événement.
 */
@Injectable()
export class AutomationRunner {
  constructor(
    private readonly rules: AutomationRepo,
    private readonly transitions: IssueTransitionService,
  ) {}

  async run(
    context: EventContext,
    event: MergeRequestEvent,
    numbers: readonly number[],
  ): Promise<void> {
    const trigger = TRIGGERS[event.action]
    if (trigger === undefined) {
      return
    }
    const rules = (await this.rules.active(context.link.id, trigger)).filter(
      (rule) =>
        rule.targetBranchPattern === null ||
        matchesBranchPattern(rule.targetBranchPattern, event.targetBranch),
    )
    const source = {
      system: 'gitlab',
      mergeRequest: {
        iid: event.iid,
        title: event.title.slice(0, TITLE_MAX),
        url: onOrigin(event.url, context.origin),
        repository: context.link.path,
      },
    }
    for (const number of numbers) {
      for (const rule of rules) {
        const outcome = await this.transitions.performForRule(context.link.projectId, number, {
          targetStatusId: rule.targetStatus.id,
          fromDone: rule.fromDone,
          source,
        })
        if (outcome === 'moved') {
          break
        }
      }
    }
  }
}
