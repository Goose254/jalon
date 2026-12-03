// -- Imports bibliothèques --
import type { PageDocument } from '@jalon/editor'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { VersionDetail, VersionPerson, VersionSummary } from './page-version.types.js'
import { PrismaService } from '../database/prisma.service.js'
import { USER_REF_SELECT, toUserRef } from '../identity/user-ref.js'

const SELECT = {
  id: true,
  sequence: true,
  label: true,
  origin: true,
  authorId: true,
  contributors: true,
  createdAt: true,
} as const

type Row = {
  id: string
  sequence: number
  label: string | null
  origin: VersionSummary['origin']
  authorId: string | null
  contributors: string[]
  createdAt: Date
}

/** Lecture de l'historique d'une page et nom des versions. */
@Injectable()
export class PageVersionRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Les versions de la plus récente à la plus ancienne, en dessous du numéro `before` ; `limit` lignes au plus. */
  async list(pageId: string, before: number | undefined, limit: number): Promise<VersionSummary[]> {
    const rows = await this.prisma.pageVersion.findMany({
      where: { pageId, ...(before === undefined ? {} : { sequence: { lt: before } }) },
      select: SELECT,
      orderBy: { sequence: 'desc' },
      take: limit,
    })

    return this.named(rows)
  }

  async find(pageId: string, id: string): Promise<VersionDetail | null> {
    const row = await this.prisma.pageVersion.findFirst({
      where: { id, pageId },
      select: { ...SELECT, contentJson: true },
    })
    if (row === null) {
      return null
    }
    const [summary] = await this.named([row])

    return { ...(summary as VersionSummary), content: row.contentJson as unknown as PageDocument }
  }

  /** Pose ou retire le nom ; `null` quand la version n'est pas de cette page. */
  async setLabel(pageId: string, id: string, label: string | null): Promise<VersionSummary | null> {
    const changed = await this.prisma.pageVersion.updateMany({
      where: { id, pageId },
      data: { label },
    })
    if (changed.count === 0) {
      return null
    }
    const row = await this.prisma.pageVersion.findUniqueOrThrow({ where: { id }, select: SELECT })

    return (await this.named([row]))[0] as VersionSummary
  }

  /** Une version par identifiant, sans contenu ; `null` quand elle n'est pas de cette page. */
  async summary(pageId: string, id: string): Promise<VersionSummary | null> {
    const row = await this.prisma.pageVersion.findFirst({ where: { id, pageId }, select: SELECT })

    return row === null ? null : ((await this.named([row]))[0] as VersionSummary)
  }

  /** Associe un nom à l'auteur et aux contributeurs de chaque ligne, en une seule lecture des comptes. */
  private async named(rows: readonly Row[]): Promise<VersionSummary[]> {
    const ids = [
      ...new Set(rows.flatMap((row) => [...row.contributors, row.authorId ?? ''])),
    ].filter((id) => id !== '')
    const users = await this.prisma.user.findMany({
      where: { id: { in: ids } },
      select: USER_REF_SELECT,
    })
    const byId = new Map<string, VersionPerson>(users.map((user) => [user.id, toUserRef(user)]))

    return rows.map((row) => ({
      id: row.id,
      sequence: row.sequence,
      label: row.label,
      origin: row.origin,
      author: row.authorId === null ? null : (byId.get(row.authorId) ?? null),
      contributors: row.contributors.flatMap((id) => {
        const person = byId.get(id)

        return person === undefined ? [] : [person]
      }),
      createdAt: row.createdAt,
    }))
  }
}
