// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type {
  AccessRequestRow,
  AccessRequestStatus,
  DecisionResult,
  NewAccessRequest,
  RecordedRequest,
} from './access-request.types.js'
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

const isUniqueViolation = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002'

@Injectable()
export class AccessRequestRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Demandes filtrées par statut : les plus récentes d'abord. */
  list(status?: AccessRequestStatus): Promise<AccessRequestRow[]> {
    return this.prisma.accessRequest.findMany({
      where: status === undefined ? {} : { status },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: SELECTION,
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
   * Approuve une demande en attente : crée le compte actif et son identité du fournisseur, puis note la
   * décision, d'un seul bloc. Une adresse ou une identité déjà connue est un conflit : un compte existant
   * n'est jamais rattaché à une identité externe par cette voie.
   */
  async approve(id: string, deciderId: string): Promise<DecisionResult> {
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
        if ((await tx.user.findUnique({ where: { email } })) !== null) {
          // Le conflit défait la décision : l'exception annule la transaction.
          throw new ConflictAbortedError()
        }
        const user = await tx.user.create({
          data: {
            email,
            displayName: request.name,
            status: 'active',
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
          request: await tx.accessRequest.findUniqueOrThrow({ where: { id }, select: SELECTION }),
          userId: user.id,
        }
      })
    } catch (error) {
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
      const request = await this.prisma.accessRequest.findUniqueOrThrow({
        where: { id },
        select: SELECTION,
      })

      return { kind: 'decided', request, userId: null }
    }
    const known = await this.prisma.accessRequest.findUnique({
      where: { id },
      select: { id: true },
    })

    return { kind: known === null ? 'not_found' : 'not_pending' }
  }
}

class ConflictAbortedError extends Error {}
