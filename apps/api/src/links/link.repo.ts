// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { LinkRow, LinkType } from './link.types.js'
import { Prisma } from '../database/generated/client.js'
import { PrismaService } from '../database/prisma.service.js'
import type { ChangeRow } from '../issues/issue.types.js'

const END = {
  id: true,
  number: true,
  title: true,
  projectId: true,
  project: { select: { key: true } },
  status: { select: { id: true, name: true, category: true } },
} as const

const SELECT = {
  id: true,
  type: true,
  sourceId: true,
  targetId: true,
  createdAt: true,
  source: { select: END },
  target: { select: END },
} as const

export type NewLink = {
  type: LinkType
  sourceId: string
  targetId: string
  creatorId: string
}

/** Ce qu'une écriture ajoute à l'historique du ticket d'où l'on agit. */
export type LinkHistory = { issueId: string; actorId: string; change: Omit<ChangeRow, 'field'> }

const toChange = (history: LinkHistory): Prisma.IssueChangeUncheckedCreateInput => ({
  issueId: history.issueId,
  actorId: history.actorId,
  field: 'link',
  before: history.change.before === null ? Prisma.DbNull : history.change.before,
  after: history.change.after === null ? Prisma.DbNull : history.change.after,
})

/** Liens entre tickets : un lien est stocké une fois et se lit des deux côtés. */
@Injectable()
export class LinkRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Liens dont le ticket est une extrémité, du plus ancien au plus récent. */
  async list(issueId: string): Promise<LinkRow[]> {
    return this.prisma.issueLink.findMany({
      where: { OR: [{ sourceId: issueId }, { targetId: issueId }] },
      select: SELECT,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    })
  }

  async find(issueId: string, id: string): Promise<LinkRow | null> {
    return this.prisma.issueLink.findFirst({
      where: { id, OR: [{ sourceId: issueId }, { targetId: issueId }] },
      select: SELECT,
    })
  }

  /** Crée le lien et son historique ; `null` quand les deux tickets sont déjà liés par ce type, dans un sens ou l'autre. */
  async create(link: NewLink, history: LinkHistory): Promise<LinkRow | null> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const created = await tx.issueLink.create({
          data: { ...link, pairKey: [link.sourceId, link.targetId].sort().join(':') },
          select: SELECT,
        })
        await tx.issueChange.create({ data: toChange(history) })

        return created
      })
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        return null
      }
      throw error
    }
  }

  /** `false` quand le lien n'existe plus. */
  async remove(id: string, history: LinkHistory): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const removed = await tx.issueLink.deleteMany({ where: { id } })
      if (removed.count === 0) {
        return false
      }
      await tx.issueChange.create({ data: toChange(history) })

      return true
    })
  }
}
