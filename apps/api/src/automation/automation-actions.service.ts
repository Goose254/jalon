// -- Imports bibliothèques --
import type { Document } from '@jalon/editor'
import { ISSUE_LABELS_MAX } from '@jalon/shared'
import type { AutomationAction, AutomationFailure } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { AutomationRuleRepo } from './automation-rule.repo.js'
import type { ActingRule, ActionResult } from './automation.types.js'
import { CommentRepo } from '../comments/comment.repo.js'
import { toIssueEventData, toIssueRef } from '../domain-events/issue-event-data.js'
import { buildChanges, changedFields, toFields } from '../issues/issue-diff.js'
import type { ResolvedRefs } from '../issues/issue-diff.js'
import { IssueRefsService } from '../issues/issue-refs.service.js'
import type { Ref } from '../issues/issue-refs.service.js'
import { IssueTransitionService } from '../issues/issue-transition.service.js'
import { IssueWriteRepo } from '../issues/issue-write.repo.js'
import { IssueRepo } from '../issues/issue.repo.js'
import type { UpdateIssueBody } from '../issues/issue.schemas.js'
import type { ChangeOrigin, IssueView } from '../issues/issue.types.js'
import { NotificationService } from '../notifications/notification.service.js'
import { EMPTY_PLAN } from '../notifications/notification.types.js'

const OK: ActionResult = { ok: true }
const DAY_MS = 24 * 60 * 60 * 1000

const fail = (reason: AutomationFailure): ActionResult => ({ ok: false, reason })

/** Le changement de champs qu'une action demande au ticket, avec l'éventuel responsable résolu pour l'historique. */
type Patch = { body: Omit<UpdateIssueBody, 'version'>; assignee?: Ref | null }

/** Le texte d'un commentaire en document : un paragraphe par ligne, sans mise en forme. */
const textDocument = (text: string): Document =>
  ({
    type: 'doc',
    content: text
      .split('\n')
      .map((line) =>
        line.trim() === ''
          ? { type: 'paragraph' }
          : { type: 'paragraph', content: [{ type: 'text', text: line }] },
      ),
  }) as unknown as Document

/** La date du jour plus `days` jours, en UTC, au format `AAAA-MM-JJ`. */
export const dueDateFrom = (now: Date, days: number): string =>
  new Date(now.getTime() + days * DAY_MS).toISOString().slice(0, 10)

/**
 * Les actions d'une règle, une par appel. Chacune relit le ticket dans le projet de la règle et passe par les mêmes
 * écritures qu'une personne : historique, outbox, notifications et règles du workflow. Ses changements n'ont pas
 * d'auteur et portent la règle comme origine ; l'événement qu'ils écrivent ne déclenche pas d'autre règle.
 */
@Injectable()
export class AutomationActions {
  constructor(
    private readonly issues: IssueRepo,
    private readonly writes: IssueWriteRepo,
    private readonly transitions: IssueTransitionService,
    private readonly refs: IssueRefsService,
    private readonly notifications: NotificationService,
    private readonly comments: CommentRepo,
    private readonly rules: AutomationRuleRepo,
  ) {}

  async run(
    rule: ActingRule,
    action: AutomationAction,
    issueId: string,
    now: Date,
  ): Promise<ActionResult> {
    switch (action.type) {
      case 'transition':
        return this.transition(rule, action.statusId, issueId)
      case 'comment':
        return this.comment(rule, action.text, issueId)
      case 'notify':
        return this.notify(rule, action, issueId)
      default:
        return this.update(rule, issueId, (issue) => this.patchFor(rule, action, issue, now))
    }
  }

  /** Le changement de champs de l'action, ou son résultat quand il n'y a rien à écrire. */
  private async patchFor(
    rule: ActingRule,
    action: AutomationAction,
    issue: IssueView,
    now: Date,
  ): Promise<Patch | ActionResult> {
    switch (action.type) {
      case 'assign':
        return this.assignment(rule, action, issue)
      case 'priority':
        return { body: { priority: action.priority } }
      case 'due':
        return { body: { dueDate: dueDateFrom(now, action.days) } }
      case 'label.add': {
        const present = issue.labels.some(
          (name) => name.toLowerCase() === action.label.toLowerCase(),
        )
        if (present) {
          return OK
        }

        return issue.labels.length >= ISSUE_LABELS_MAX
          ? fail('rejected')
          : { body: { labels: [...issue.labels, action.label] } }
      }
      case 'label.remove':
        return {
          body: {
            labels: issue.labels.filter(
              (name) => name.toLowerCase() !== action.label.toLowerCase(),
            ),
          },
        }
      default:
        return fail('error')
    }
  }

  private async assignment(
    rule: ActingRule,
    action: Extract<AutomationAction, { type: 'assign' }>,
    issue: IssueView,
  ): Promise<Patch | ActionResult> {
    const target = await this.person(rule, action.to === 'nobody' ? null : action, issue)
    if (typeof target === 'object' && target !== null) {
      return target
    }
    if (target === null) {
      return { body: { assigneeId: null }, assignee: null }
    }
    const assignee = await this.reader(rule.projectId, target)

    return assignee === null
      ? fail('member_unavailable')
      : { body: { assigneeId: target }, assignee }
  }

  /**
   * Le compte que vise une action d'attribution ou de notification ; `null` pour personne. Une cible absente (pas de
   * responsable de projet, pas de rapporteur) est un échec.
   */
  private async person(
    rule: ActingRule,
    target: {
      to: 'user' | 'lead' | 'reporter' | 'assignee' | 'nobody'
      userId: string | null
    } | null,
    issue: IssueView,
  ): Promise<string | null | ActionResult> {
    switch (target?.to) {
      case undefined:
      case 'nobody':
        return null
      case 'user':
        return target.userId ?? fail('member_unavailable')
      case 'reporter':
        return issue.reporter?.id ?? fail('no_reporter')
      case 'assignee':
        return issue.assignee?.id ?? fail('no_assignee')
      case 'lead':
        return (await this.rules.projectLead(rule.projectId)) ?? fail('no_lead')
    }
  }

  /** Le compte quand il est actif et lit le projet ; `null` sinon. */
  private async reader(projectId: string, userId: string): Promise<Ref | null> {
    try {
      return await this.refs.activeReader(projectId, userId)
    } catch {
      return null
    }
  }

  /** Applique le changement de champs de l'action ; une version périmée fait relire le ticket une fois. */
  private async update(
    rule: ActingRule,
    issueId: string,
    patchOf: (issue: IssueView) => Promise<Patch | ActionResult>,
  ): Promise<ActionResult> {
    const origin = this.origin(rule)
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const issue = await this.issues.findById(rule.projectId, issueId)
      if (issue === null) {
        return fail('issue_missing')
      }
      if (issue.archivedAt !== null) {
        return fail('issue_archived')
      }
      const patch = await patchOf(issue)
      if ('ok' in patch) {
        return patch
      }
      const body = { ...patch.body, version: issue.version } as UpdateIssueBody
      const changed = changedFields(issue, body)
      if (changed.length === 0) {
        return OK
      }
      const resolved: ResolvedRefs =
        patch.assignee === undefined ? {} : { assignee: patch.assignee }
      const assigned = changed.includes('assignee')
        ? await this.notifications.forAssignment(rule.projectId, null, body.assigneeId)
        : EMPTY_PLAN
      // La personne assignée lit quelle règle l'a désignée.
      const plan =
        assigned.recipients.length === 0
          ? assigned
          : {
              ...assigned,
              source: { system: 'automation' as const, rule: { id: rule.id, name: rule.name } },
            }
      const result = await this.writes.update(rule.projectId, issue.id, issue.version, {
        fields: toFields(body, changed),
        ...(changed.includes('labels') && body.labels !== undefined ? { labels: body.labels } : {}),
        rows: buildChanges(issue, body, resolved, changed),
        actorId: null,
        origin,
        notifications: plan,
        event: (updated) => ({
          name: 'issue.updated',
          projectId: rule.projectId,
          actor: null,
          origin: { ruleId: rule.id },
          issue: toIssueEventData(updated),
          changedFields: [...changed],
        }),
      })
      switch (result.kind) {
        case 'done':
          await this.notifications.deliver(plan, result.issue)

          return OK
        case 'stale':
          continue
        case 'not_found':
          return fail('issue_missing')
        default:
          return fail(result.reason === 'issue_archived' ? 'issue_archived' : 'rejected')
      }
    }

    return fail('stale')
  }

  /** Passage au statut par la machinerie des règles GitLab : il faut une transition depuis le statut courant. */
  private async transition(
    rule: ActingRule,
    statusId: string,
    issueId: string,
  ): Promise<ActionResult> {
    const issue = await this.issues.findById(rule.projectId, issueId)
    if (issue === null) {
      return fail('issue_missing')
    }
    if (issue.archivedAt !== null) {
      return fail('issue_archived')
    }
    if (!(await this.rules.statusExists(rule.projectId, statusId))) {
      return fail('status_missing')
    }
    const outcome = await this.transitions.performForRule(rule.projectId, issue.number, {
      targetStatusId: statusId,
      fromDone: true,
      origin: this.origin(rule),
    })
    switch (outcome) {
      case 'moved':
      case 'already_there':
        return OK
      case 'ticket_missing':
        return fail('issue_missing')
      case 'stale':
        return fail('stale')
      default:
        return fail('no_transition')
    }
  }

  /** Commentaire sans auteur, nommé par la règle ; il ne notifie personne (l'action de notification est là pour ça). */
  private async comment(rule: ActingRule, text: string, issueId: string): Promise<ActionResult> {
    const issue = await this.issues.findById(rule.projectId, issueId)
    if (issue === null) {
      return fail('issue_missing')
    }
    if (issue.archivedAt !== null) {
      return fail('issue_archived')
    }
    await this.comments.create(
      issue.id,
      null,
      textDocument(text),
      [],
      EMPTY_PLAN,
      (comment) => ({
        name: 'issue.commented',
        projectId: rule.projectId,
        actor: null,
        origin: { ruleId: rule.id },
        issue: toIssueRef(issue),
        commentId: comment.id,
      }),
      this.origin(rule),
    )

    return OK
  }

  /** Notification en application, selon les préférences ; un destinataire qui ne lit pas le projet est un échec. */
  private async notify(
    rule: ActingRule,
    action: Extract<AutomationAction, { type: 'notify' }>,
    issueId: string,
  ): Promise<ActionResult> {
    const issue = await this.issues.findById(rule.projectId, issueId)
    if (issue === null) {
      return fail('issue_missing')
    }
    const target = await this.person(rule, action, issue)
    if (target === null || typeof target === 'object') {
      return target ?? fail('error')
    }
    if ((await this.reader(rule.projectId, target)) === null) {
      return fail('not_reader')
    }
    const plan = await this.notifications.forRule(rule.projectId, target, {
      id: rule.id,
      name: rule.name,
    })
    await this.notifications.notify(plan, issue)

    return OK
  }

  private origin(rule: ActingRule): ChangeOrigin {
    return { kind: 'rule', rule: { id: rule.id, name: rule.name } }
  }
}
