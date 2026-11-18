// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { API_TOKEN_PREFIX } from './api-token.format.js'
import { readNarrowing } from './token-narrowing.js'
import { Prisma } from '../../database/generated/client.js'
import { PrismaService } from '../../database/prisma.service.js'
import type { ApiTokenView, TokenNarrowing } from '../service-account.types.js'

export type NewApiToken = {
  serviceAccountId: string
  name: string
  tokenHash: string
  lastFour: string
  expiresAt: Date
  narrowing: TokenNarrowing | null
  createdById: string
}

/** Ce que l'authentification lit d'un jeton et de son compte. */
export type TokenIdentity = {
  id: string
  serviceAccountId: string
  tokenHash: string
  expiresAt: Date
  revokedAt: Date | null
  narrowing: TokenNarrowing | null | undefined
  accountActive: boolean
}

type Row = {
  id: string
  name: string
  lastFour: string
  expiresAt: Date
  narrowing: Prisma.JsonValue
  revokedAt: Date | null
  createdAt: Date
  lastUsedAt: Date | null
  lastUsedIp: string | null
}

const SELECTION = {
  id: true,
  name: true,
  lastFour: true,
  expiresAt: true,
  narrowing: true,
  revokedAt: true,
  createdAt: true,
  lastUsedAt: true,
  lastUsedIp: true,
} as const

const toView = (row: Row, now: Date): ApiTokenView => ({
  id: row.id,
  name: row.name,
  prefix: API_TOKEN_PREFIX,
  lastFour: row.lastFour,
  expiresAt: row.expiresAt,
  narrowing: readNarrowing(row.narrowing) ?? null,
  state: row.revokedAt !== null ? 'revoked' : row.expiresAt <= now ? 'expired' : 'active',
  createdAt: row.createdAt,
  revokedAt: row.revokedAt,
  lastUsedAt: row.lastUsedAt,
  lastUsedIp: row.lastUsedIp,
})

/** Jetons d'API : seule l'empreinte du jeton est écrite. */
@Injectable()
export class ApiTokenRepo {
  constructor(private readonly prisma: PrismaService) {}

  async create(input: NewApiToken): Promise<ApiTokenView> {
    const row = await this.prisma.apiToken.create({
      data: {
        serviceAccountId: input.serviceAccountId,
        name: input.name,
        tokenHash: input.tokenHash,
        lastFour: input.lastFour,
        expiresAt: input.expiresAt,
        narrowing: input.narrowing === null ? Prisma.DbNull : input.narrowing,
        createdById: input.createdById,
      },
      select: SELECTION,
    })

    return toView(row, new Date())
  }

  /** Jetons du compte, les plus récents d'abord. */
  async listOf(serviceAccountId: string): Promise<ApiTokenView[]> {
    const rows = await this.prisma.apiToken.findMany({
      where: { serviceAccountId },
      select: SELECTION,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    })
    const now = new Date()

    return rows.map((row) => toView(row, now))
  }

  /** Révoque le jeton du compte ; `null` quand il n'y est pas, sinon la vue (déjà révoqué : inchangé). */
  async revoke(serviceAccountId: string, tokenId: string): Promise<ApiTokenView | null> {
    await this.prisma.apiToken.updateMany({
      where: { id: tokenId, serviceAccountId, revokedAt: null },
      data: { revokedAt: new Date() },
    })
    const row = await this.prisma.apiToken.findFirst({
      where: { id: tokenId, serviceAccountId },
      select: SELECTION,
    })

    return row === null ? null : toView(row, new Date())
  }

  /** Révoque tous les jetons actifs du compte ; rend leur nombre. */
  async revokeAllOf(serviceAccountId: string): Promise<number> {
    const result = await this.prisma.apiToken.updateMany({
      where: { serviceAccountId, revokedAt: null },
      data: { revokedAt: new Date() },
    })

    return result.count
  }

  /** Le jeton qui porte cette empreinte, avec l'état de son compte ; `null` quand il n'existe pas ou n'est pas d'un compte de service. */
  async findByHash(tokenHash: string): Promise<TokenIdentity | null> {
    const row = await this.prisma.apiToken.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        serviceAccountId: true,
        tokenHash: true,
        expiresAt: true,
        revokedAt: true,
        narrowing: true,
        serviceAccount: { select: { user: { select: { status: true, kind: true } } } },
      },
    })
    if (row === null) {
      return null
    }
    const { status, kind } = row.serviceAccount.user

    return {
      id: row.id,
      serviceAccountId: row.serviceAccountId,
      tokenHash: row.tokenHash,
      expiresAt: row.expiresAt,
      revokedAt: row.revokedAt,
      narrowing: readNarrowing(row.narrowing),
      accountActive: status === 'active' && kind === 'service_account',
    }
  }

  /** Note la dernière utilisation du jeton. */
  async touchUsed(tokenId: string, address: string | null, at: Date): Promise<void> {
    await this.prisma.apiToken.updateMany({
      where: { id: tokenId },
      data: { lastUsedAt: at, lastUsedIp: address },
    })
  }
}
