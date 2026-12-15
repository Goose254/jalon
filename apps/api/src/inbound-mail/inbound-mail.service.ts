// -- Imports bibliothèques --
import type { InboundRefusal } from '@jalon/shared'
import { Inject, Injectable, Logger } from '@nestjs/common'

// -- Imports internes --
import { InboundGate } from './inbound-gate.service.js'
import type { Refusal } from './inbound-gate.service.js'
import { InboundMailSettingsService } from './inbound-mail-settings.service.js'
import { InboundMailRepo } from './inbound-mail.repo.js'
import { EXPLAINED_REFUSALS, messageRefusedMail } from './inbound-mail.templates.js'
import type { ExplainedRefusal } from './inbound-mail.templates.js'
import { MessageTimeout, refusalEntry, refusalEntryOf, withTimeout } from './inbound-run.utils.js'
import { InboundWriter } from './inbound-writer.service.js'
import { MAILBOX_OPENER, classifyMailboxFailure } from './mailbox.js'
import type { InboundMailConfig, MailboxEntry, MailboxOpener, MailboxSession } from './mailbox.js'
import { attemptKey, messageKey } from './message-key.js'
import { parseMessage } from './parsed-message.js'
import type { InboundMessage } from './parsed-message.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { MailService } from '../mail/mail.service.js'
import { ValkeyService } from '../valkey/valkey.service.js'

/** Messages téléchargés au plus par relève : la suivante reprend les autres. */
export const MESSAGES_PER_RUN = 20
/** Messages dont on lit les en-têtes au plus par relève : des messages écartés ne retardent pas ceux d'un membre. */
export const HEADERS_PER_RUN = 100
/** Délai de traitement d'un message ; au-delà, la relève s'arrête et le message est mis de côté. */
export const MESSAGE_TIMEOUT_MS = 30_000
/**
 * Durée d'une relève au-delà de laquelle aucun nouveau message n'est pris. Avec le délai d'un message en cours, une
 * relève dure au plus 5 min 30 s, bien en deçà des 15 minutes du verrou de la tâche de maintenance.
 */
export const RUN_BUDGET_MS = 5 * 60_000
/** Échecs inattendus d'un même message de la boîte avant qu'il soit mis de côté. */
export const MAX_ATTEMPTS = 3
/** Une explication de refus au plus par compte et par heure. */
const EXPLANATION_EVERY_MS = 60 * 60 * 1000
/** Le journal et les empreintes des messages se gardent ce nombre de jours. */
export const RETENTION_DAYS = 30

const DAY_MS = 24 * 60 * 60 * 1000

/** Ce qu'une étape a fait d'un message : rien téléchargé, le corps téléchargé, ou la relève doit s'arrêter. */
type StepResult = 'headers' | 'body' | 'stop'

/**
 * La relève du courriel entrant : une connexion par passage, des en-têtes lus d'abord, un corps téléchargé seulement
 * pour un message admis, un délai par message. La tâche de maintenance qui l'appelle tient un verrou Valkey : deux
 * processus ne relèvent jamais la boîte en même temps. Un message traité (accepté ou refusé) est déplacé ou supprimé ;
 * un échec inattendu, à quelque moment que ce soit, le laisse non lu pour la relève suivante, au plus `MAX_ATTEMPTS`
 * fois comptées par UID, puis il est mis de côté, comme un message dont le traitement dépasse son délai. Le message
 * brut n'est jamais conservé.
 */
@Injectable()
export class InboundMailService {
  private readonly logger = new Logger(InboundMailService.name)

  constructor(
    private readonly settings: InboundMailSettingsService,
    private readonly repo: InboundMailRepo,
    private readonly gate: InboundGate,
    private readonly writer: InboundWriter,
    private readonly mail: MailService,
    private readonly valkey: ValkeyService,
    @Inject(MAILBOX_OPENER) private readonly open: MailboxOpener,
    @Inject(APP_CONFIG) private readonly config: Pick<Env, 'APP_ORIGIN'>,
  ) {}

  /**
   * Relève la boîte si le courriel entrant est activé et que l'intervalle réglé est écoulé ; rend le nombre lu. Passé
   * `deadline` (horloge réelle, en millisecondes), aucun nouveau message n'est pris : la suite attend la relève suivante.
   */
  async run(now: Date, force = false, deadline = Date.now() + RUN_BUDGET_MS): Promise<number> {
    if (!(await this.settings.enabled())) {
      return 0
    }
    const config = await this.settings.config()
    if (config === null) {
      return 0
    }
    const last = await this.repo.lastPoll()
    if (
      !force &&
      last !== null &&
      now.getTime() - last.at.getTime() < config.intervalMinutes * 60_000 - 5_000
    ) {
      return 0
    }
    let session: MailboxSession
    try {
      session = await this.open(config)
    } catch (error) {
      const result = classifyMailboxFailure(error)
      this.logger.warn(`Relève du courriel entrant impossible : ${result}`)
      await this.repo.recordPoll(now, result, 0)

      return 0
    }
    let processed = 0
    let bodies = 0
    try {
      for (const entry of await session.unseen(HEADERS_PER_RUN)) {
        if (bodies >= MESSAGES_PER_RUN || Date.now() >= deadline) {
          break
        }
        const step = await this.step(session, config, entry, now)
        processed += 1
        if (step === 'stop') {
          break
        }
        bodies += step === 'body' ? 1 : 0
      }
      await this.repo.recordPoll(now, 'ok', processed)
    } catch (error) {
      const result = classifyMailboxFailure(error)
      this.logger.warn(`Relève du courriel entrant interrompue : ${result}`)
      await this.repo.recordPoll(now, result, processed)
    } finally {
      await session.close().catch(() => undefined)
    }

    return processed
  }

  /** Purge le journal et les empreintes plus anciens que la durée de conservation. */
  async prune(now: Date, batch: number): Promise<number> {
    return this.repo.prune(new Date(now.getTime() - RETENTION_DAYS * DAY_MS), batch)
  }

  /** Une étape entière, lecture, décision, écriture et rangement compris, sous un seul délai et une seule reprise. */
  private async step(
    session: MailboxSession,
    config: InboundMailConfig,
    entry: MailboxEntry,
    now: Date,
  ): Promise<StepResult> {
    const state: { head: InboundMessage | null; body: boolean } = { head: null, body: false }
    try {
      await withTimeout(this.handle(session, config, entry, now, state), MESSAGE_TIMEOUT_MS)

      return state.body ? 'body' : 'headers'
    } catch (error) {
      const timedOut = error instanceof MessageTimeout
      const key = attemptKey(config, session.uidValidity, entry.uid)
      const attempts = await this.repo.recordFailure(key, now)
      this.logger.error(
        `Traitement d'un message entrant impossible (essai ${attempts}) : ${timedOut ? 'délai dépassé' : 'erreur inattendue'}`,
      )
      // Un traitement qui a dépassé son délai peut encore aboutir : le reprendre risquerait un doublon.
      if (timedOut || attempts >= MAX_ATTEMPTS) {
        await this.repo.log(refusalEntry(null, state.head, 'failed'), now)
        await session.setAside(entry.uid).catch(() => undefined)
      }

      return timedOut ? 'stop' : state.body ? 'body' : 'headers'
    }
  }

  private async handle(
    session: MailboxSession,
    config: InboundMailConfig,
    entry: MailboxEntry,
    now: Date,
    state: { head: InboundMessage | null; body: boolean },
  ): Promise<void> {
    const head = await parseMessage(await session.headers(entry.uid))
    state.head = head
    if (head === null) {
      await this.repo.log(refusalEntry('malformed', null), now)
      await session.finish(entry.uid)

      return
    }
    const decision = await this.gate.check(head, config, entry.size, now)
    if (!decision.ok) {
      await this.settle(session, entry.uid, decision.refusal, now)

      return
    }
    const { admission } = decision
    const { account, kind } = admission
    state.body = true
    const source = await session.source(entry.uid)
    const message = await parseMessage(source)
    // Sans `Message-ID`, l'empreinte dépend du corps : elle se vérifie de nouveau une fois le message téléchargé.
    const key = messageKey(config, account.id, message ?? head, source) ?? ''
    const seen = await this.gate.seen(key)
    if (seen !== null) {
      await this.settle(session, entry.uid, { ...refusalEntryOf(seen, account, kind) }, now)

      return
    }
    if (message === null) {
      await this.repo.log(refusalEntry('malformed', head), now)
      await this.repo.markDone(key, now)
      await session.finish(entry.uid)

      return
    }
    await this.repo.markPending(key, now)
    let written = false
    const outcome = await this.writer
      .write(admission, message, async () => {
        written = true
        await this.repo.markDone(key, now)
      })
      .catch(async (error: unknown) => {
        if (!written) {
          await this.repo.forgetPending(key).catch(() => undefined)
        }
        throw error
      })
    if (!written) {
      await this.repo.markDone(key, now)
    }
    if (outcome.ok) {
      await this.repo.log(
        {
          sender: account.email,
          senderDomain: null,
          kind,
          projectId: outcome.projectId,
          issue: outcome.issue,
          outcome: 'accepted',
          reason: null,
        },
        now,
      )
    } else {
      await this.refuse(
        { ...refusalEntryOf(outcome.reason, account, kind), projectId: outcome.projectId },
        now,
      )
    }
    await session.finish(entry.uid)
  }

  /**
   * Range un message refusé ; un message dont l'écriture a été interrompue est mis de côté sans être réécrit, et noté
   * en échec.
   */
  private async settle(
    session: MailboxSession,
    uid: number,
    refusal: Refusal,
    now: Date,
  ): Promise<void> {
    if (refusal.reason !== 'interrupted') {
      await this.refuse(refusal, now)
      await session.finish(uid)

      return
    }
    await this.repo.log(
      {
        sender: refusal.account?.email ?? null,
        senderDomain: refusal.account === null ? refusal.senderDomain : null,
        kind: refusal.kind,
        projectId: refusal.projectId,
        issue: null,
        outcome: 'failed',
        reason: 'interrupted',
      },
      now,
    )
    await session.setAside(uid)
  }

  private async refuse(refusal: Refusal, now: Date): Promise<void> {
    if (refusal.logged) {
      await this.repo.log(
        {
          sender: refusal.account?.email ?? null,
          senderDomain: refusal.account === null ? refusal.senderDomain : null,
          kind: refusal.kind,
          projectId: refusal.projectId,
          issue: null,
          outcome: 'refused',
          reason: refusal.reason,
        },
        now,
      )
    }
    const account = refusal.account
    if (
      !refusal.explain ||
      account === null ||
      !(EXPLAINED_REFUSALS as readonly InboundRefusal[]).includes(refusal.reason)
    ) {
      return
    }
    const first = await this.valkey.client.set(
      `jalon:mail-in:explained:${account.id}`,
      '1',
      'PX',
      EXPLANATION_EVERY_MS,
      'NX',
    )
    if (first === null) {
      return
    }
    const context = await this.mail.contextFor(account.id)
    await this.mail.send(
      messageRefusedMail(
        account.email,
        refusal.reason as ExplainedRefusal,
        this.config.APP_ORIGIN,
        context,
      ),
    )
  }
}
