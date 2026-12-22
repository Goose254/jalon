// -- Imports bibliothèques --
import {
  RECURRENCE_FAILURES_MAX,
  RECURRENCE_OUTCOMES,
  RECURRENCE_REASONS,
  RECURRENCE_RUNS_KEPT,
} from '@jalon/shared'
import type { RecurrenceOutcome, RecurrenceReason } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { RecurrencePass, RecurrenceRunView } from './recurrence.types.js'
import { Prisma } from '../database/generated/client.js'
import { PrismaService } from '../database/prisma.service.js'
import { hasCode } from '../fields/field-positions.js'
import type { CreationStep } from '../issues/issue-write.repo.js'

const SELECT = {
  id: true,
  createdAt: true,
  occurrence: true,
  outcome: true,
  reason: true,
  issueKey: true,
  issueNumber: true,
} as const

const ORDER = [
  { createdAt: 'desc' },
  { occurrence: { sort: 'desc', nulls: 'last' } },
  { id: 'desc' },
] as const

type Row = Prisma.TicketRecurrenceRunGetPayload<{ select: typeof SELECT }>

const toRun = (row: Row): RecurrenceRunView => ({
  id: row.id,
  at: row.createdAt,
  occurrence: row.occurrence,
  outcome: RECURRENCE_OUTCOMES.find((outcome) => outcome === row.outcome) ?? 'failed',
  reason:
    row.reason === null
      ? null
      : (RECURRENCE_REASONS.find((reason) => reason === row.reason) ?? 'error'),
  issue:
    row.issueKey === null || row.issueNumber === null
      ? null
      : { key: row.issueKey, number: row.issueNumber },
})

/** L'occurrence a déjà été traitée, ou la récurrence a changé depuis sa lecture : rien ne s'écrit. */
export class PassTakenError extends Error {}

type Settlement = {
  outcome: Exclude<RecurrenceOutcome, 'missed'>
  reason?: RecurrenceReason
  issue?: { id: string; key: string; number: number }
}

/**
 * Journal des occurrences, et l'avancée du calendrier qui s'écrit avec lui. Un passage ne compte qu'une fois : il avance
 * `next_run_at` à la condition que l'occurrence attendue y soit encore, et sa ligne est unique sur la récurrence et
 * l'occurrence. Le ticket, quand il y en a un, se crée dans la même transaction.
 */
@Injectable()
export class RecurrenceRunRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** L'écriture qui accompagne la création du ticket ; elle l'annule avec `PassTakenError` si le passage est déjà fait. */
  created(pass: RecurrencePass): CreationStep {
    return async (tx, { id, key, number }) => {
      await this.write(tx, pass, { outcome: 'created', issue: { id, key, number } })
    }
  }

  /** L'écriture qui accompagne une création demandée à la main : une ligne au journal, le calendrier ne bouge pas. */
  createdByHand(recurrenceId: string, now: Date): CreationStep {
    return async (tx, { id, key, number }) => {
      await tx.ticketRecurrenceRun.create({
        data: {
          recurrenceId,
          outcome: 'created',
          issueId: id,
          issueKey: key,
          issueNumber: number,
          createdAt: now,
        },
      })
    }
  }

  /** Note une occurrence sans ticket ; rend vrai quand cet échec met la récurrence en pause. */
  async settle(
    pass: RecurrencePass,
    outcome: 'skipped' | 'failed',
    reason: RecurrenceReason,
  ): Promise<boolean> {
    return this.prisma.$transaction((tx) => this.write(tx, pass, { outcome, reason }))
  }

  /**
   * Avance le calendrier d'une occurrence déjà au journal sans toucher à rien d'autre : le cas d'une horloge qui a
   * reculé, où l'occurrence attendue a déjà eu lieu.
   */
  async skipKnown(pass: RecurrencePass): Promise<void> {
    await this.prisma.ticketRecurrence.updateMany({
      where: {
        id: pass.id,
        nextRunAt: pass.expected,
        runs: { some: { occurrence: pass.occurrence } },
      },
      data: { nextRunAt: pass.next },
    })
  }

  private async write(
    tx: Prisma.TransactionClient,
    pass: RecurrencePass,
    { outcome, reason, issue }: Settlement,
  ): Promise<boolean> {
    const advanced = await tx.ticketRecurrence.updateMany({
      where: {
        id: pass.id,
        enabled: true,
        nextRunAt: pass.expected,
        project: { archivedAt: null },
      },
      data: {
        nextRunAt: pass.next,
        occurrences: { increment: pass.elapsed },
        failures: outcome === 'failed' ? { increment: 1 } : 0,
        ...(issue === undefined ? {} : { lastIssueId: issue.id }),
      },
    })
    if (advanced.count === 0) {
      throw new PassTakenError()
    }
    try {
      await tx.ticketRecurrenceRun.create({
        data: {
          recurrenceId: pass.id,
          occurrence: pass.occurrence,
          outcome,
          reason: reason ?? null,
          issueId: issue?.id ?? null,
          issueKey: issue?.key ?? null,
          issueNumber: issue?.number ?? null,
          createdAt: pass.now,
        },
      })
    } catch (error) {
      throw hasCode(error, 'P2002') ? new PassTakenError() : error
    }
    await tx.ticketRecurrenceRun.createMany({
      data: pass.missed.map((occurrence) => ({
        recurrenceId: pass.id,
        occurrence,
        outcome: 'missed',
        createdAt: pass.now,
      })),
      skipDuplicates: true,
    })
    if (outcome !== 'failed') {
      return false
    }
    const paused = await tx.ticketRecurrence.updateMany({
      where: { id: pass.id, failures: { gte: RECURRENCE_FAILURES_MAX } },
      data: { enabled: false, pausedAt: pass.now },
    })

    return paused.count > 0
  }

  /** Les dernières occurrences de la récurrence, de la plus récente à la plus ancienne. */
  async runs(recurrenceId: string): Promise<RecurrenceRunView[]> {
    const rows = await this.prisma.ticketRecurrenceRun.findMany({
      where: { recurrenceId },
      select: SELECT,
      orderBy: [...ORDER],
      take: RECURRENCE_RUNS_KEPT,
    })

    return rows.map(toRun)
  }

  /** La dernière ligne du journal de chaque récurrence, quand elle en a une. */
  async lastRuns(recurrenceIds: readonly string[]): Promise<Map<string, RecurrenceRunView>> {
    const rows = await Promise.all(
      recurrenceIds.map((recurrenceId) =>
        this.prisma.ticketRecurrenceRun.findFirst({
          where: { recurrenceId },
          select: { ...SELECT, recurrenceId: true },
          orderBy: [...ORDER],
        }),
      ),
    )

    return new Map(rows.flatMap((row) => (row === null ? [] : [[row.recurrenceId, toRun(row)]])))
  }

  /** Supprime au plus `limit` lignes au-delà des plus récentes de leur récurrence ; rend leur nombre. */
  async prune(limit: number): Promise<number> {
    return this.prisma.$executeRaw(Prisma.sql`
      DELETE FROM ticket_recurrence_run
      WHERE id IN (
        SELECT id FROM (
          SELECT id,
            row_number() OVER (
              PARTITION BY recurrence_id ORDER BY created_at DESC, occurrence DESC NULLS LAST, id DESC
            ) AS rank
          FROM ticket_recurrence_run
        ) ranked
        WHERE ranked.rank > ${RECURRENCE_RUNS_KEPT}
        LIMIT ${limit}
      )
    `)
  }
}
