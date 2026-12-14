// -- Imports bibliothèques --
import type { Language } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type {
  AccessRequestRow,
  AccessRequestStatus,
  DecisionResult,
  NewAccessRequest,
  RecordedRequest,
} from './access-request.types.js'
import { AuthzRepo } from '../authz/authz.repo.js'
import type { Db } from '../authz/authz.repo.js'
import { PrismaService } from '../database/prisma.service.js'

const SELECTION = {
  id: true,
  provider: true,
  email: true,
  name: true,
  username: true,
  status: true,
  createdAt: true,
  decidedAt: true,
  decidedBy: { select: { id: true, displayName: true } },
} as const

type DecidedRow = Omit<AccessRequestRow, 'existingAccount'>

const isUniqueViolation = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002'

@Injectable()
export class AccessRequestRepo {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authz: AuthzRepo,
  ) {}

  /** Demandes filtrées par statut : les plus récentes d'abord ; une demande en attente dit si son adresse a déjà un compte. */
  async list(status?: AccessRequestStatus): Promise<AccessRequestRow[]> {
    const rows = await this.prisma.accessRequest.findMany({
      where: status === undefined ? {} : { status },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: SELECTION,
    })
    const emails = rows.filter((row) => row.status === 'pending').map((row) => normalise(row.email))
    const accounts =
      emails.length === 0
        ? []
        : await this.prisma.user.findMany({
            where: { email: { in: emails }, kind: 'person' },
            select: {
              id: true,
              email: true,
              displayName: true,
              status: true,
              externalIdentities: { select: { provider: true } },
            },
          })

    return rows.map((row) => {
      const account =
        row.status === 'pending'
          ? accounts.find((candidate) => candidate.email === normalise(row.email))
          : undefined

      return {
        ...row,
        existingAccount:
          account === undefined
            ? null
            : {
                id: account.id,
                displayName: account.displayName,
                status: account.status,
                linkable:
                  account.status === 'active' &&
                  !account.externalIdentities.some(
                    (identity) => identity.provider === row.provider,
                  ),
              },
      }
    })
  }

  /**
   * Enregistre la demande d'une identité du fournisseur : au plus une demande en attente par identité, et
   * une demande refusée n'est jamais rouverte. Un verrou par identité serialise deux retours simultanés.
   */
  record(input: NewAccessRequest): Promise<RecordedRequest> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`access_request:${input.provider}:${input.subject}`}::text, 0))`
      const open = await tx.accessRequest.findMany({
        where: {
          provider: input.provider,
          subject: input.subject,
          status: { in: ['pending', 'refused'] },
        },
        select: { id: true, status: true },
      })
      const refused = open.find((request) => request.status === 'refused')
      if (refused !== undefined) {
        return { kind: 'refused', id: refused.id }
      }
      const [pending] = open
      if (pending !== undefined) {
        return { kind: 'pending', id: pending.id }
      }
      const created = await tx.accessRequest.create({ data: input, select: { id: true } })

      return { kind: 'created', id: created.id }
    })
  }

  /**
   * Approuve une demande en attente, puis note la décision, d'un seul bloc. Sans compte à cette adresse, crée le
   * compte actif et son identité du fournisseur. Avec un compte de personne actif qui n'a pas encore d'identité
   * chez ce fournisseur, rattache l'identité à ce compte : c'est l'approbation explicite d'un administrateur, la
   * seule voie qui rattache à un compte existant. Un compte de service, un compte désactivé ou déjà rattaché,
   * une identité déjà prise sont des conflits ; un compte administrateur n'est rattaché que si `mayLinkAdmin`.
   */
  async approve(
    id: string,
    deciderId: string,
    mayLinkAdmin: boolean,
    language: Language,
  ): Promise<DecisionResult> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const decided = await tx.accessRequest.updateMany({
          where: { id, status: 'pending' },
          data: { status: 'approved', decidedById: deciderId, decidedAt: new Date() },
        })
        if (decided.count !== 1) {
          const known = await tx.accessRequest.findUnique({ where: { id }, select: { id: true } })

          return { kind: known === null ? 'not_found' : 'not_pending' }
        }
        const request = await tx.accessRequest.findUniqueOrThrow({ where: { id } })
        const email = request.email.trim().toLowerCase()
        const existing = await tx.user.findUnique({
          where: { email },
          select: { id: true, kind: true, status: true },
        })
        if (existing !== null) {
          // Un refus défait la décision : l'exception annule la transaction.
          if (existing.kind !== 'person' || existing.status !== 'active') {
            throw new ConflictAbortedError()
          }
          const holder = (await this.authz.instanceAdminIdsAmong([existing.id], tx)).has(
            existing.id,
          )
          if (holder && !mayLinkAdmin) {
            throw new ForbiddenAbortedError()
          }
          const linked = await tx.externalIdentity.count({
            where: { userId: existing.id, provider: request.provider },
          })
          if (linked > 0) {
            throw new ConflictAbortedError()
          }
          await tx.externalIdentity.create({
            data: {
              userId: existing.id,
              provider: request.provider,
              subject: request.subject,
              username: request.username ?? email.split('@')[0] ?? email,
            },
          })

          return {
            kind: 'decided',
            request: await this.decided(tx, id),
            userId: existing.id,
            linkedTo: existing.id,
          }
        }
        const user = await tx.user.create({
          data: {
            email,
            displayName: request.name,
            status: 'active',
            language,
            externalIdentities: {
              create: {
                provider: request.provider,
                subject: request.subject,
                username: request.username ?? email.split('@')[0] ?? email,
              },
            },
          },
        })

        return {
          kind: 'decided',
          request: await this.decided(tx, id),
          userId: user.id,
          linkedTo: null,
        }
      })
    } catch (error) {
      if (error instanceof ForbiddenAbortedError) {
        return { kind: 'forbidden' }
      }
      if (error instanceof ConflictAbortedError || isUniqueViolation(error)) {
        return { kind: 'conflict' }
      }
      throw error
    }
  }

  /** Refuse une demande en attente. */
  async refuse(id: string, deciderId: string): Promise<DecisionResult> {
    const decided = await this.prisma.accessRequest.updateManyAndReturn({
      where: { id, status: 'pending' },
      data: { status: 'refused', decidedById: deciderId, decidedAt: new Date() },
      select: { id: true },
    })
    if (decided.length === 1) {
      return {
        kind: 'decided',
        request: await this.decided(this.prisma, id),
        userId: null,
        linkedTo: null,
      }
    }
    const known = await this.prisma.accessRequest.findUnique({
      where: { id },
      select: { id: true },
    })

    return { kind: known === null ? 'not_found' : 'not_pending' }
  }

  /** La demande décidée, relue : une décision ne porte plus de compte existant. */
  private async decided(db: Db, id: string): Promise<AccessRequestRow> {
    const row: DecidedRow = await db.accessRequest.findUniqueOrThrow({
      where: { id },
      select: SELECTION,
    })

    return { ...row, existingAccount: null }
  }
}

const normalise = (email: string): string => email.trim().toLowerCase()

class ConflictAbortedError extends Error {}

class ForbiddenAbortedError extends Error {}
