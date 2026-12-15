// -- Imports bibliothèques --
import type { InboundRefusal } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { dmarcVerdict } from './auth-results.js'
import { InboundKeyService } from './inbound-key.service.js'
import { InboundMailRepo } from './inbound-mail.repo.js'
import type { SenderAccount } from './inbound-mail.repo.js'
import { domainOf, targetOf } from './mail-address.js'
import { MESSAGE_MAX_BYTES } from './mailbox.js'
import type { InboundMailConfig } from './mailbox.js'
import { automationReason } from './message-filter.js'
import { messageKey } from './message-key.js'
import type { InboundMessage } from './parsed-message.js'
import { ProjectMailRepo } from './project-mail.repo.js'
import type { InboxTarget } from './project-mail.repo.js'
import { isAddressToken, verifyReply } from './reply-token.js'
import { AuthzService } from '../authz/authz.service.js'
import { hashToken } from '../crypto/token.js'
import { RateLimitService } from '../rate-limit/rate-limit.service.js'

/** Messages admis par heure pour un même compte, puis pour un même projet. */
export const PER_ACCOUNT_PER_HOUR = 20
export const PER_PROJECT_PER_HOUR = 100

const HOUR_MS = 60 * 60 * 1000

/** Où écrire, une fois tout vérifié. */
export type Admission =
  | { kind: 'ticket'; account: SenderAccount; inbox: InboxTarget }
  | {
      kind: 'reply'
      account: SenderAccount
      issue: { id: string; projectId: string; number: number; key: string }
    }

/**
 * Un refus. `account` n'est posé que pour un expéditeur authentifié par DMARC dont l'adresse est celle d'un compte :
 * seule son adresse entre au journal, et seul un compte qui peut écrire reçoit une explication (`explain`).
 */
export type Refusal = {
  reason: InboundRefusal
  senderDomain: string | null
  account: SenderAccount | null
  explain: boolean
  kind: 'ticket' | 'reply' | null
  projectId: string | null
  /** Vrai pour le premier dépassement d'une limite dans sa fenêtre : seul celui-là est inscrit au journal. */
  logged: boolean
}

export type GateResult = { ok: true; admission: Admission } | { ok: false; refusal: Refusal }

/**
 * Qui peut écrire, et où : seulement une personne qui aurait pu le faire dans l'application. Le message doit venir
 * d'une personne (pas d'un automate ni d'une liste), viser une seule adresse reconnue, porter un résultat DMARC `pass`
 * écrit par le serveur de confiance pour le domaine de son unique `From:`, et cette adresse doit être celle d'un
 * compte de personne actif qui détient, au moment du traitement, le droit de créer ou de commenter.
 */
@Injectable()
export class InboundGate {
  constructor(
    private readonly repo: InboundMailRepo,
    private readonly projects: ProjectMailRepo,
    private readonly keys: InboundKeyService,
    private readonly authz: AuthzService,
    private readonly limits: RateLimitService,
  ) {}

  /**
   * Ne lit que les en-têtes : un message refusé ici n'est jamais téléchargé en entier. `size` est la taille annoncée
   * par le serveur.
   */
  async check(
    message: InboundMessage,
    config: InboundMailConfig,
    size: number,
    now: Date,
  ): Promise<GateResult> {
    const oversize = size > MESSAGE_MAX_BYTES
    const from = message.sender ?? ''
    const declared = message.from.length === 1 ? (message.from[0] ?? '') : ''
    const senderDomain = domainOf(from === '' ? declared : from)
    const refuse = (reason: InboundRefusal, extra: Partial<Refusal> = {}): GateResult => ({
      ok: false,
      refusal: {
        reason,
        senderDomain,
        account: null,
        explain: false,
        kind: null,
        projectId: null,
        logged: true,
        ...extra,
      },
    })
    const automated = automationReason(message.headerLines)
    if (automated !== null) {
      return refuse(automated)
    }
    if (from === '' || senderDomain === null) {
      return refuse('from_invalid')
    }
    const target = targetOf(config.address, message.recipients)
    if (target === 'none' || target === 'ambiguous') {
      return refuse(target === 'none' ? 'no_target' : 'ambiguous_target')
    }
    const kind: Refusal['kind'] = target.kind === 'project' ? 'ticket' : 'reply'
    const verdict = dmarcVerdict(message.headerLines, config.authservId, senderDomain)
    if (!verdict.ok) {
      return refuse(verdict.reason, { kind })
    }
    const account = await this.repo.senderAccount(from.toLowerCase())
    if (account === null) {
      return refuse('unknown_sender', { kind })
    }
    if (account.kind !== 'person' || account.status !== 'active') {
      return refuse('account_ineligible', { kind, account })
    }
    const seen = await this.seen(messageKey(config, account.id, message, null))
    if (seen !== null) {
      return refuse(seen, { kind, account })
    }
    const known: Partial<Refusal> = { kind, account, explain: true }
    const accountLimit = await this.overLimit('mail-in-account', account.id, PER_ACCOUNT_PER_HOUR)
    if (accountLimit !== null) {
      return refuse('rate_limited', { ...known, explain: false, logged: accountLimit })
    }
    if (oversize) {
      return refuse('too_large', known)
    }
    const caller = { userId: account.id }
    if (target.kind === 'project') {
      const inbox = isAddressToken(target.token)
        ? await this.projects.findByTokenHash(hashToken(target.token))
        : null
      if (inbox === null) {
        return refuse('unknown_token', known)
      }
      const scoped = { ...known, projectId: inbox.projectId }
      if (!inbox.enabled || inbox.archived) {
        return refuse('project_disabled', scoped)
      }
      if (!(await this.authz.can(caller, 'issue.create', { projectId: inbox.projectId }))) {
        return refuse('no_permission', scoped)
      }
      const projectLimit = await this.overLimit(
        'mail-in-project',
        inbox.projectId,
        PER_PROJECT_PER_HOUR,
      )
      if (projectLimit !== null) {
        return refuse('rate_limited', { ...scoped, explain: false, logged: projectLimit })
      }

      return { ok: true, admission: { kind: 'ticket', account, inbox } }
    }
    const check =
      this.keys.key === null
        ? ({ ok: false, reason: 'token_invalid' } as const)
        : verifyReply(this.keys.key, target.token, account.id, now)
    if (!check.ok) {
      return refuse(check.reason, known)
    }
    const issue = await this.repo.issueById(check.issueId)
    if (issue === null) {
      return refuse('issue_missing', known)
    }
    const scoped = { ...known, projectId: issue.projectId }
    const keys = await this.authz.keysAt(caller, { projectId: issue.projectId })
    if (!keys.has('project.read') || !keys.has('issue.comment')) {
      return refuse('no_permission', scoped)
    }
    const projectLimit = await this.overLimit(
      'mail-in-project',
      issue.projectId,
      PER_PROJECT_PER_HOUR,
    )
    if (projectLimit !== null) {
      return refuse('rate_limited', { ...scoped, explain: false, logged: projectLimit })
    }

    return { ok: true, admission: { kind: 'reply', account, issue } }
  }

  /**
   * `duplicate` pour un message déjà écrit, `interrupted` pour un message dont l'écriture a commencé sans être notée
   * finie ; `null` pour un message nouveau, ou sans empreinte encore calculable.
   */
  async seen(key: string | null): Promise<'duplicate' | 'interrupted' | null> {
    const state = key === null ? null : await this.repo.messageState(key)

    return state === null ? null : state.done ? 'duplicate' : 'interrupted'
  }

  /** `null` sous la limite ; sinon vrai pour le premier dépassement de la fenêtre, faux pour les suivants. */
  private async overLimit(scope: string, subject: string, limit: number): Promise<boolean | null> {
    if (await this.limits.allow(scope, subject, limit, HOUR_MS)) {
      return null
    }

    return this.limits.allow(`${scope}-logged`, subject, 1, HOUR_MS)
  }
}
