// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { ATTACHMENTS_MAX } from './attachment.types.js'
import type { AttachmentRecord, AttachmentView, NewAttachment } from './attachment.types.js'
import { Prisma } from '../database/generated/client.js'
import { PrismaService } from '../database/prisma.service.js'
import { USER_REF_SELECT, toUserRefOrNull } from '../identity/user-ref.js'

const SELECT = {
  id: true,
  fileName: true,
  contentType: true,
  size: true,
  sha256: true,
  storageKey: true,
  uploaderId: true,
  createdAt: true,
  uploader: { select: USER_REF_SELECT },
} as const

const toView = (row: AttachmentRecord): AttachmentView => ({
  id: row.id,
  fileName: row.fileName,
  contentType: row.contentType,
  size: row.size,
  sha256: row.sha256,
  uploader: toUserRefOrNull(row.uploader),
  createdAt: row.createdAt,
})

/** Ligne d'historique d'une pièce jointe : le nom et la taille suffisent à la reconnaître plus tard. */
const changeData = (
  issueId: string,
  actorId: string,
  attachment: { id: string; fileName: string; size: number },
  added: boolean,
): Prisma.IssueChangeUncheckedCreateInput => {
  const value = { id: attachment.id, name: attachment.fileName, size: attachment.size }

  return {
    issueId,
    actorId,
    field: 'attachment',
    before: added ? Prisma.DbNull : value,
    after: added ? value : Prisma.DbNull,
  }
}

/** Métadonnées des pièces jointes ; les fichiers sont rangés par le stockage. */
@Injectable()
export class AttachmentRepo {
  constructor(private readonly prisma: PrismaService) {}

  async list(issueId: string): Promise<AttachmentView[]> {
    const rows = await this.prisma.issueAttachment.findMany({
      where: { issueId },
      select: SELECT,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    })

    return rows.map(toView)
  }

  /** Les pièces jointes avec leur clé de stockage, pour les recopier. */
  async listRecords(issueId: string): Promise<AttachmentRecord[]> {
    return this.prisma.issueAttachment.findMany({
      where: { issueId },
      select: SELECT,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    })
  }

  async find(issueId: string, id: string): Promise<AttachmentRecord | null> {
    return this.prisma.issueAttachment.findFirst({ where: { id, issueId }, select: SELECT })
  }

  /** Inscrit la pièce jointe et son historique ; `null` quand le ticket a déjà le nombre maximal de pièces jointes. */
  async create(
    issueId: string,
    uploaderId: string,
    input: NewAttachment,
  ): Promise<AttachmentView | null> {
    return this.prisma.$transaction(async (tx) => {
      // Le verrou du ticket fait compter les pièces jointes sans concurrence.
      await tx.$queryRaw`SELECT 1 FROM "issue" WHERE "id" = ${issueId}::uuid FOR UPDATE`
      if ((await tx.issueAttachment.count({ where: { issueId } })) >= ATTACHMENTS_MAX) {
        return null
      }
      const row = await tx.issueAttachment.create({
        data: { issueId, uploaderId, ...input },
        select: SELECT,
      })
      await tx.issueChange.create({ data: changeData(issueId, uploaderId, row, true) })

      return toView(row)
    })
  }

  /** Supprime la ligne et écrit l'historique ; rend la clé du fichier, ou `null` quand la pièce jointe n'existe plus. */
  async remove(issueId: string, id: string, actorId: string): Promise<string | null> {
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.issueAttachment.findFirst({ where: { id, issueId }, select: SELECT })
      if (row === null) {
        return null
      }
      await tx.issueAttachment.delete({ where: { id } })
      await tx.issueChange.create({ data: changeData(issueId, actorId, row, false) })

      return row.storageKey
    })
  }
}
