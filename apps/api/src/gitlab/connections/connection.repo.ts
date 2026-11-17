// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { ConnectionPatch, ConnectionRecord, NewConnection } from './connection.types.js'
import type { GitlabConnection as Row } from '../../database/generated/client.js'
import { Prisma } from '../../database/generated/client.js'
import { PrismaService } from '../../database/prisma.service.js'

/** La ligne de la base rendue en connexion, jeton chiffré compris. */
export const toConnectionRecord = (row: Row): ConnectionRecord => ({
  id: row.id,
  name: row.name,
  baseUrl: row.baseUrl,
  tokenSealed: row.tokenSealed,
  tokenHint: row.tokenHint,
  tokenExpiresAt: row.tokenExpiresAt,
  scopes: Array.isArray(row.scopes) ? row.scopes.filter((s) => typeof s === 'string') : null,
  botUserId: row.botUserId,
  botUsername: row.botUsername,
  botName: row.botName,
  createdAt: row.createdAt,
})

const toScopes = (scopes: string[] | null): Prisma.InputJsonValue | typeof Prisma.DbNull =>
  scopes === null ? Prisma.DbNull : scopes

/** Connexions GitLab de l'instance. Le jeton chiffré n'est lu que pour construire un client. */
@Injectable()
export class ConnectionRepo {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<{ record: ConnectionRecord; linkCount: number }[]> {
    const rows = await this.prisma.gitlabConnection.findMany({
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      include: { _count: { select: { links: true } } },
    })

    return rows.map((row) => ({ record: toConnectionRecord(row), linkCount: row._count.links }))
  }

  async find(id: string): Promise<ConnectionRecord | null> {
    const row = await this.prisma.gitlabConnection.findUnique({ where: { id } })

    return row === null ? null : toConnectionRecord(row)
  }

  async countLinks(id: string): Promise<number> {
    return this.prisma.gitlabLink.count({ where: { connectionId: id } })
  }

  async create(input: NewConnection): Promise<ConnectionRecord> {
    return toConnectionRecord(
      await this.prisma.gitlabConnection.create({
        data: { ...input, scopes: toScopes(input.scopes) },
      }),
    )
  }

  async update(id: string, patch: ConnectionPatch): Promise<ConnectionRecord | null> {
    const { scopes, ...rest } = patch
    try {
      return toConnectionRecord(
        await this.prisma.gitlabConnection.update({
          where: { id },
          data: { ...rest, ...(scopes === undefined ? {} : { scopes: toScopes(scopes) }) },
        }),
      )
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2025'
      ) {
        return null
      }
      throw error
    }
  }

  /** Supprime la connexion ; faux quand elle n'existe plus. Une clé étrangère retient celle qui a des liens. */
  async delete(id: string): Promise<boolean> {
    const result = await this.prisma.gitlabConnection.deleteMany({ where: { id } })

    return result.count > 0
  }
}
