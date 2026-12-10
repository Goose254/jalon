// -- Imports bibliothèques --
import { AUTOMATION_FAILURES } from '@jalon/shared'
import type { AutomationFailure } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { RunOutcome, RunView } from './automation.types.js'
import { Prisma } from '../database/generated/client.js'
import { PrismaService } from '../database/prisma.service.js'
import { hasCode } from '../fields/field-positions.js'

type ExecutionRow = {
  id: string
  createdAt: Date
  issueKey: string
  outcome: string
  reason: string | null
}

const isFailure = (value: string | null): value is AutomationFailure =>
  value !== null && (AUTOMATION_FAILURES as readonly string[]).includes(value)

/** Une exécution restée en cours (le processus s'est arrêté pendant ses actions) se lit comme interrompue. */
const toRun = (row: ExecutionRow): RunView =>
  row.outcome === 'ok'
    ? { id: row.id, at: row.createdAt, issueKey: row.issueKey, outcome: 'ok', reason: null }
    : {
        id: row.id,
        at: row.createdAt,
        issueKey: row.issueKey,
        outcome: 'failed',
        reason:
          row.outcome === 'running' ? 'interrupted' : isFailure(row.reason) ? row.reason : 'error',
      }

const RUN_SELECT = {
  id: true,
  createdAt: true,
  issueKey: true,
  outcome: true,
  reason: true,
} as const

/** Ce qu'une exécution réserve : la ligne du journal, et pour un déclencheur planifié le repère du ticket. */
export type Claim = {
  ruleId: string
  issue: { id: string; key: string }
  occurrence: string
  /** Vrai pour un déclencheur planifié : le repère du ticket passe à cette occurrence. */
  marks: boolean
}

/**
 * Journal des exécutions des règles. Une exécution se réserve avant ses actions : la ligne est unique sur la règle et
 * l'occurrence, si bien qu'une seconde remise du même événement ne refait rien.
 */
@Injectable()
export class AutomationExecutionRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Réserve l'exécution ; rend son identifiant, ou `null` quand cette occurrence a déjà été traitée. */
  async claim(claim: Claim): Promise<string | null> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const row = await tx.automationExecution.create({
          data: {
            ruleId: claim.ruleId,
            issueId: claim.issue.id,
            issueKey: claim.issue.key,
            occurrence: claim.occurrence,
            outcome: 'running',
          },
          select: { id: true },
        })
        if (claim.marks) {
          await tx.automationMarker.upsert({
            where: { ruleId_issueId: { ruleId: claim.ruleId, issueId: claim.issue.id } },
            create: {
              ruleId: claim.ruleId,
              issueId: claim.issue.id,
              occurrence: claim.occurrence,
            },
            update: { occurrence: claim.occurrence },
          })
        }

        return row.id
      })
    } catch (error) {
      if (hasCode(error, 'P2002')) {
        return null
      }
      throw error
    }
  }

  async finish(id: string, outcome: RunOutcome, reason: AutomationFailure | null): Promise<void> {
    await this.prisma.automationExecution.updateMany({
      where: { id },
      data: { outcome, reason },
    })
  }

  /** Écrit une exécution déjà jugée, sans action : l'abandon d'une exécution au-delà du débit permis. */
  async record(claim: Claim, reason: AutomationFailure): Promise<void> {
    await this.prisma.automationExecution.createMany({
      data: [
        {
          ruleId: claim.ruleId,
          issueId: claim.issue.id,
          issueKey: claim.issue.key,
          occurrence: `dropped:${claim.occurrence}`,
          outcome: 'failed',
          reason,
        },
      ],
      skipDuplicates: true,
    })
  }

  /** Les dernières exécutions de la règle, de la plus récente à la plus ancienne. */
  async runs(ruleId: string, limit: number): Promise<RunView[]> {
    const rows = await this.prisma.automationExecution.findMany({
      where: { ruleId },
      select: RUN_SELECT,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
    })

    return rows.map(toRun)
  }

  /** La dernière exécution de chaque règle, quand elle en a une. */
  async lastRuns(ruleIds: readonly string[]): Promise<Map<string, RunView>> {
    const rows = await Promise.all(
      ruleIds.map((ruleId) =>
        this.prisma.automationExecution.findFirst({
          where: { ruleId },
          select: { ...RUN_SELECT, ruleId: true },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        }),
      ),
    )

    return new Map(rows.flatMap((row) => (row === null ? [] : [[row.ruleId, toRun(row)]])))
  }

  /**
   * Supprime au plus `limit` exécutions plus anciennes que `cutoff` ou au-delà des `kept` plus récentes de leur règle ;
   * rend leur nombre. Les repères des déclencheurs planifiés ne sont pas touchés.
   */
  async prune(cutoff: Date, kept: number, limit: number): Promise<number> {
    return this.prisma.$executeRaw(Prisma.sql`
      DELETE FROM automation_execution
      WHERE id IN (
        SELECT id FROM (
          SELECT id, created_at,
            row_number() OVER (PARTITION BY rule_id ORDER BY created_at DESC, id DESC) AS rank
          FROM automation_execution
        ) ranked
        WHERE ranked.created_at < ${cutoff} OR ranked.rank > ${kept}
        LIMIT ${limit}
      )
    `)
  }
}
