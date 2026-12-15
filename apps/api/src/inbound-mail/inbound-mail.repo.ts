// -- Imports bibliothèques --
import type {
  InboundLogEntry,
  InboundOutcome,
  InboundRefusal,
  InboundTestResult,
} from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { AuditCursor } from '../audit/audit.types.js'
import { PrismaService } from '../database/prisma.service.js'

/** Une ligne du journal à écrire. */
export type InboundLogWrite = {
  sender: string | null
  senderDomain: string | null
  kind: 'ticket' | 'reply' | null
  projectId: string | null
  issue: { key: string; number: number } | null
  outcome: InboundOutcome
  reason: InboundRefusal | null
}

/** Le compte d'une adresse d'expéditeur, avec de quoi juger s'il peut écrire. */
export type SenderAccount = {
  id: string
  email: string
  kind: 'person' | 'service_account' | 'guest'
  status: 'invited' | 'active' | 'deactivated'
  language: string
}

/** État d'un message déjà vu : traité ou non, et ses échecs inattendus. */
export type MessageState = { done: boolean; attempts: number }

const POLL_ROW = 1

/** Messages relevés, journal des messages reçus et dernière relève : le seul accès à ces tables. */
@Injectable()
export class InboundMailRepo {
  constructor(private readonly prisma: PrismaService) {}

  async senderAccount(email: string): Promise<SenderAccount | null> {
    return this.prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, kind: true, status: true, language: true },
    })
  }

  /** Le ticket d'une adresse de réponse, ou `null` quand il n'existe plus. */
  async issueById(
    id: string,
  ): Promise<{ id: string; projectId: string; number: number; key: string } | null> {
    const row = await this.prisma.issue.findUnique({
      where: { id },
      select: { id: true, projectId: true, number: true, project: { select: { key: true } } },
    })

    return row === null
      ? null
      : {
          id: row.id,
          projectId: row.projectId,
          number: row.number,
          key: `${row.project.key}-${row.number}`,
        }
  }

  async messageState(key: string): Promise<MessageState | null> {
    const row = await this.prisma.inboundMailMessage.findUnique({
      where: { messageKey: key },
      select: { doneAt: true, attempts: true },
    })

    return row === null ? null : { done: row.doneAt !== null, attempts: row.attempts }
  }

  async markDone(key: string, at: Date): Promise<void> {
    await this.prisma.inboundMailMessage.upsert({
      where: { messageKey: key },
      create: { messageKey: key, doneAt: at, lastAttemptAt: at },
      update: { doneAt: at, lastAttemptAt: at },
    })
  }

  /**
   * Inscrit l'empreinte d'un message dont l'écriture commence : une empreinte restée en attente signale une écriture
   * interrompue, et le message n'est jamais réécrit.
   */
  async markPending(key: string, at: Date): Promise<void> {
    await this.prisma.inboundMailMessage.create({ data: { messageKey: key, lastAttemptAt: at } })
  }

  /** Retire une empreinte en attente quand l'écriture a échoué sans rien écrire. */
  async forgetPending(key: string): Promise<void> {
    await this.prisma.inboundMailMessage.deleteMany({ where: { messageKey: key, doneAt: null } })
  }

  /** Compte un échec inattendu et rend le total. */
  async recordFailure(key: string, at: Date): Promise<number> {
    const row = await this.prisma.inboundMailMessage.upsert({
      where: { messageKey: key },
      create: { messageKey: key, attempts: 1, lastAttemptAt: at },
      update: { attempts: { increment: 1 }, lastAttemptAt: at },
      select: { attempts: true },
    })

    return row.attempts
  }

  async log(entry: InboundLogWrite, at: Date): Promise<void> {
    await this.prisma.inboundMailLog.create({
      data: {
        createdAt: at,
        sender: entry.sender,
        senderDomain: entry.senderDomain,
        kind: entry.kind,
        projectId: entry.projectId,
        issueKey: entry.issue?.key ?? null,
        issueNumber: entry.issue?.number ?? null,
        outcome: entry.outcome,
        reason: entry.reason,
      },
    })
  }

  /** Du plus récent au plus ancien, après le curseur ; `limit` lignes au plus. */
  async page(after: AuditCursor | undefined, limit: number): Promise<InboundLogEntry[]> {
    const rows = await this.prisma.inboundMailLog.findMany({
      where:
        after === undefined
          ? {}
          : {
              OR: [
                { createdAt: { lt: after.createdAt } },
                { createdAt: after.createdAt, id: { lt: after.id } },
              ],
            },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
      include: { project: { select: { id: true, key: true, name: true } } },
    })

    return rows.map((row) => ({
      id: row.id,
      at: row.createdAt.toISOString(),
      sender: row.sender,
      senderDomain: row.senderDomain,
      kind: row.kind === 'ticket' || row.kind === 'reply' ? row.kind : null,
      project: row.project,
      issue:
        row.issueKey === null || row.issueNumber === null
          ? null
          : { key: row.issueKey, number: row.issueNumber },
      outcome: row.outcome as InboundOutcome,
      reason: row.reason as InboundRefusal | null,
    }))
  }

  /** Supprime un lot de lignes du journal et de messages relevés plus anciens que `before` ; rend le nombre supprimé. */
  async prune(before: Date, batch: number): Promise<number> {
    const logs = await this.prisma.inboundMailLog.findMany({
      where: { createdAt: { lt: before } },
      select: { id: true },
      take: batch,
    })
    const messages = await this.prisma.inboundMailMessage.findMany({
      where: { createdAt: { lt: before } },
      select: { id: true },
      take: batch,
    })
    const [removedLogs, removedMessages] = await this.prisma.$transaction([
      this.prisma.inboundMailLog.deleteMany({ where: { id: { in: logs.map((row) => row.id) } } }),
      this.prisma.inboundMailMessage.deleteMany({
        where: { id: { in: messages.map((row) => row.id) } },
      }),
    ])

    return removedLogs.count + removedMessages.count
  }

  async recordPoll(at: Date, result: InboundTestResult, processed: number): Promise<void> {
    await this.prisma.inboundMailPoll.upsert({
      where: { id: POLL_ROW },
      create: { id: POLL_ROW, polledAt: at, result, processed },
      update: { polledAt: at, result, processed },
    })
  }

  async lastPoll(): Promise<{ at: Date; result: InboundTestResult; processed: number } | null> {
    const row = await this.prisma.inboundMailPoll.findUnique({ where: { id: POLL_ROW } })

    return row === null
      ? null
      : { at: row.polledAt, result: row.result as InboundTestResult, processed: row.processed }
  }
}
