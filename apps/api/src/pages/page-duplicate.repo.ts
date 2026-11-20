// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { NewAttachment } from '../attachments/attachment.types.js'
import { PrismaService } from '../database/prisma.service.js'

/** Une pièce jointe à recopier : de quoi la lire dans le stockage et en inscrire la copie. */
export type CopiableAttachment = NewAttachment & { id: string }

/** Accès aux pièces jointes et à la suppression d'une copie ratée, pour la duplication d'une page. */
@Injectable()
export class PageDuplicateRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Les pièces jointes de la page, de la plus ancienne à la plus récente. */
  attachmentsOf(pageId: string): Promise<CopiableAttachment[]> {
    return this.prisma.pageAttachment.findMany({
      where: { pageId },
      select: {
        id: true,
        fileName: true,
        contentType: true,
        size: true,
        sha256: true,
        storageKey: true,
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    })
  }

  /** Inscrit la copie d'une pièce jointe sur la nouvelle page, au nom de qui copie ; rend son identifiant. */
  async addAttachment(pageId: string, uploaderId: string, input: NewAttachment): Promise<string> {
    const row = await this.prisma.pageAttachment.create({
      data: { pageId, uploaderId, ...input },
      select: { id: true },
    })

    return row.id
  }

  /** Supprime la copie d'une page qui n'a pas pu être menée à terme ; ses pièces jointes partent avec elle. */
  async discard(pageId: string): Promise<void> {
    await this.prisma.page.deleteMany({ where: { id: pageId } })
  }
}
