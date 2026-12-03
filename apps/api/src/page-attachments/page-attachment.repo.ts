// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type {
  AttachmentRecord,
  AttachmentView,
  NewAttachment,
} from '../attachments/attachment.types.js'
import { PrismaService } from '../database/prisma.service.js'
import { USER_REF_SELECT, toUserRefOrNull } from '../identity/user-ref.js'

/** Nombre maximal de pièces jointes d'une page. */
export const PAGE_ATTACHMENTS_MAX = 200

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

/** Métadonnées des pièces jointes d'une page ; les fichiers sont rangés par le stockage. */
@Injectable()
export class PageAttachmentRepo {
  constructor(private readonly prisma: PrismaService) {}

  async list(pageId: string): Promise<AttachmentView[]> {
    const rows = await this.prisma.pageAttachment.findMany({
      where: { pageId },
      select: SELECT,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    })

    return rows.map(toView)
  }

  find(pageId: string, id: string): Promise<AttachmentRecord | null> {
    return this.prisma.pageAttachment.findFirst({ where: { id, pageId }, select: SELECT })
  }

  /** Inscrit la pièce jointe ; `null` quand la page a déjà le nombre maximal de pièces jointes. */
  create(pageId: string, uploaderId: string, input: NewAttachment): Promise<AttachmentView | null> {
    return this.prisma.$transaction(async (tx) => {
      // Le verrou de la page fait compter les pièces jointes sans concurrence.
      await tx.$queryRaw`SELECT 1 FROM "page" WHERE "id" = ${pageId}::uuid FOR UPDATE`
      if ((await tx.pageAttachment.count({ where: { pageId } })) >= PAGE_ATTACHMENTS_MAX) {
        return null
      }
      const row = await tx.pageAttachment.create({
        data: { pageId, uploaderId, ...input },
        select: SELECT,
      })

      return toView(row)
    })
  }

  /** Supprime la ligne ; rend la clé du fichier, ou `null` quand la pièce jointe n'existe plus. */
  async remove(pageId: string, id: string): Promise<string | null> {
    const row = await this.prisma.pageAttachment.findFirst({
      where: { id, pageId },
      select: { storageKey: true },
    })
    if (row === null) {
      return null
    }
    const removed = await this.prisma.pageAttachment.deleteMany({ where: { id, pageId } })

    return removed.count > 0 ? row.storageKey : null
  }

  /** Vrai quand le contenu enregistré de la page affiche encore cette pièce jointe dans une image. */
  async isShown(pageId: string, id: string): Promise<boolean> {
    const rows = await this.prisma.$queryRaw<{ shown: boolean }[]>`
      SELECT jsonb_path_exists(
        p."content_json",
        '$.** ? (@.type == "image" && @.attrs.attachmentId == $id)',
        jsonb_build_object('id', ${id}::text)
      ) AS shown
      FROM "page" p WHERE p."id" = ${pageId}::uuid`

    return rows[0]?.shown === true
  }
}
