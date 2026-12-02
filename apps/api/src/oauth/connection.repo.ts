// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'
import { z } from 'zod'

// -- Imports internes --
import type { ConnectionAccess, ConnectionLimits, RevokeReason } from './oauth.types.js'
import { Prisma } from '../database/generated/client.js'
import { PrismaService } from '../database/prisma.service.js'

const limitsSchema = z
  .object({ projects: z.array(z.uuid()), spaces: z.array(z.uuid()) })
  .strict()
  .nullable()

/** Les limites lues en base ; `undefined` quand la valeur est illisible (la connexion est alors refusée). */
export const readLimits = (value: unknown): ConnectionLimits | undefined => {
  const parsed = limitsSchema.safeParse(value ?? null)

  return parsed.success ? parsed.data : undefined
}

/** Ce que l'authentification et le point d'entrée des jetons lisent d'une connexion. */
export type ConnectionState = {
  id: string
  userId: string
  clientDbId: string
  clientId: string
  clientName: string | null
  refreshAllowed: boolean
  access: ConnectionAccess
  limits: ConnectionLimits | undefined
  resource: string
  expiresAt: Date
  revokedAt: Date | null
  /** Vrai pour une personne active ; faux pour un compte désactivé, invité ou un compte de service. */
  personActive: boolean
}

/** Un jeton trouvé par son empreinte, avec sa connexion. */
export type FoundToken = {
  id: string
  tokenHash: string
  expiresAt: Date
  usedAt: Date | null
  connection: ConnectionState
}

export type NewConnection = {
  userId: string
  clientDbId: string
  access: ConnectionAccess
  limits: ConnectionLimits
  resource: string
  expiresAt: Date
}

export type IssuedHashes = {
  accessHash: string
  accessExpiresAt: Date
  refreshHash: string | null
}

const CONNECTION_SELECTION = {
  id: true,
  userId: true,
  clientId: true,
  access: true,
  limits: true,
  resource: true,
  expiresAt: true,
  revokedAt: true,
  user: { select: { status: true, kind: true } },
  client: { select: { clientId: true, name: true, refreshAllowed: true } },
} as const

type ConnectionRow = Prisma.OAuthConnectionGetPayload<{ select: typeof CONNECTION_SELECTION }>

const toState = (row: ConnectionRow): ConnectionState => ({
  id: row.id,
  userId: row.userId,
  clientDbId: row.clientId,
  clientId: row.client.clientId,
  clientName: row.client.name,
  refreshAllowed: row.client.refreshAllowed,
  access: row.access,
  limits: readLimits(row.limits),
  resource: row.resource,
  expiresAt: row.expiresAt,
  revokedAt: row.revokedAt,
  personActive: row.user.status === 'active' && row.user.kind === 'person',
})

/** Vrai quand la connexion peut encore servir : ni révoquée, ni échue, personne active, limites lisibles. */
export const isLive = (connection: ConnectionState, now: Date): boolean =>
  connection.revokedAt === null &&
  connection.expiresAt.getTime() > now.getTime() &&
  connection.personActive &&
  connection.limits !== undefined

/** Connexions d'assistants et leurs jetons : seules les empreintes des jetons sont écrites. */
@Injectable()
export class ConnectionRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Ouvre une connexion et ses premiers jetons dans une même transaction ; rend son identifiant. */
  async open(input: NewConnection, hashes: IssuedHashes): Promise<string> {
    const connection = await this.prisma.oAuthConnection.create({
      data: {
        userId: input.userId,
        clientId: input.clientDbId,
        access: input.access,
        limits: input.limits === null ? Prisma.DbNull : input.limits,
        resource: input.resource,
        expiresAt: input.expiresAt,
        tokens: { create: tokenRows(hashes, input.expiresAt) },
      },
      select: { id: true },
    })

    return connection.id
  }

  async findToken(tokenHash: string, kind: 'access' | 'refresh'): Promise<FoundToken | null> {
    const row = await this.prisma.oAuthToken.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        kind: true,
        tokenHash: true,
        expiresAt: true,
        usedAt: true,
        connection: { select: CONNECTION_SELECTION },
      },
    })
    if (row === null || row.kind !== kind) {
      return null
    }

    return {
      id: row.id,
      tokenHash: row.tokenHash,
      expiresAt: row.expiresAt,
      usedAt: row.usedAt,
      connection: toState(row.connection),
    }
  }

  /**
   * Échange un jeton de rafraîchissement : il est marqué utilisé et les nouveaux jetons écrits, dans une transaction.
   * Faux quand un autre échange l'a déjà marqué : c'est un rejeu.
   */
  rotate(
    refreshId: string,
    connectionId: string,
    connectionExpiry: Date,
    hashes: IssuedHashes,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const marked = await tx.oAuthToken.updateMany({
        where: { id: refreshId, usedAt: null },
        data: { usedAt: new Date() },
      })
      if (marked.count !== 1) {
        return false
      }
      await tx.oAuthToken.createMany({
        data: tokenRows(hashes, connectionExpiry).map((row) => ({ ...row, connectionId })),
      })

      return true
    })
  }

  /** Révoque la connexion si elle ne l'est pas déjà ; vrai quand cet appel l'a révoquée. */
  async revoke(id: string, reason: RevokeReason, byId: string | null): Promise<boolean> {
    const result = await this.prisma.oAuthConnection.updateMany({
      where: { id, revokedAt: null },
      data: { revokedAt: new Date(), revokeReason: reason, revokedById: byId },
    })

    return result.count === 1
  }

  /** Révoque toutes les connexions actives de la personne ; rend les identifiants et les noms des clients révoqués. */
  async revokeAllOf(
    userId: string,
    reason: RevokeReason,
    byId: string | null,
  ): Promise<{ id: string; clientName: string | null }[]> {
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.oAuthConnection.findMany({
        where: { userId, revokedAt: null },
        select: { id: true, client: { select: { name: true } } },
      })
      await tx.oAuthConnection.updateMany({
        where: { id: { in: rows.map((row) => row.id) }, revokedAt: null },
        data: { revokedAt: new Date(), revokeReason: reason, revokedById: byId },
      })

      return rows.map((row) => ({ id: row.id, clientName: row.client.name }))
    })
  }

  /** Connexions actives de la personne, les plus récentes d'abord. */
  listLive(userId: string, now: Date) {
    return this.prisma.oAuthConnection.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: now } },
      select: {
        id: true,
        access: true,
        limits: true,
        createdAt: true,
        expiresAt: true,
        lastUsedAt: true,
        lastUsedIp: true,
        client: { select: { name: true } },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    })
  }

  /** La connexion active de la personne, avec le nom de son client ; `null` pour celle d'un autre compte. */
  findLiveOf(userId: string, id: string, now: Date) {
    return this.prisma.oAuthConnection.findFirst({
      where: { id, userId, revokedAt: null, expiresAt: { gt: now } },
      select: { id: true, client: { select: { name: true, clientId: true } } },
    })
  }

  /** La personne et le nom du client d'une connexion, quel que soit son état. */
  async ownerOf(id: string): Promise<{ userId: string; clientName: string | null } | null> {
    const row = await this.prisma.oAuthConnection.findUnique({
      where: { id },
      select: { userId: true, client: { select: { name: true } } },
    })

    return row === null ? null : { userId: row.userId, clientName: row.client.name }
  }

  countLive(userId: string, now: Date): Promise<number> {
    return this.prisma.oAuthConnection.count({
      where: { userId, revokedAt: null, expiresAt: { gt: now } },
    })
  }

  /** Clé et nom des projets et des espaces que des limites désignent ; un élément disparu n'y figure pas. */
  async namesOf(
    projectIds: readonly string[],
    spaceIds: readonly string[],
  ): Promise<Map<string, { key: string; name: string }>> {
    const [projects, spaces] = await Promise.all([
      this.prisma.project.findMany({
        where: { id: { in: [...projectIds] } },
        select: { id: true, key: true, name: true },
      }),
      this.prisma.space.findMany({
        where: { id: { in: [...spaceIds] } },
        select: { id: true, key: true, name: true },
      }),
    ])

    return new Map([...projects, ...spaces].map((row) => [row.id, row]))
  }

  /** Note la dernière utilisation de la connexion. */
  async touchUsed(id: string, address: string | null, at: Date): Promise<void> {
    await this.prisma.oAuthConnection.updateMany({
      where: { id },
      data: { lastUsedAt: at, lastUsedIp: address },
    })
  }
}

const tokenRows = (hashes: IssuedHashes, connectionExpiry: Date) => [
  { kind: 'access' as const, tokenHash: hashes.accessHash, expiresAt: hashes.accessExpiresAt },
  ...(hashes.refreshHash === null
    ? []
    : [{ kind: 'refresh' as const, tokenHash: hashes.refreshHash, expiresAt: connectionExpiry }]),
]
