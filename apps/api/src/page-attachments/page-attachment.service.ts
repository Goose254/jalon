// -- Imports bibliothèques --
import type { Readable } from 'node:stream'

import {
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common'
import type { Request } from 'express'

// -- Imports internes --
import { PageAttachmentRepo } from './page-attachment.repo.js'
import { AttachmentStorage, AttachmentMissingError } from '../attachments/attachment-storage.js'
import type { AttachmentRecord, AttachmentView } from '../attachments/attachment.types.js'
import { isInlineImage } from '../attachments/download.js'
import { receiveUpload } from '../attachments/multipart.js'
import { sniffType } from '../attachments/sniff.js'
import { AuditService } from '../audit/audit.service.js'
import { AuthzService } from '../authz/authz.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { conflict } from '../authz/conflict.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { PageService } from '../pages/page.service.js'

/** Marge de l'enveloppe multipart (bornes, en-têtes de partie) au-dessus de la taille du fichier. */
const ENVELOPE_BYTES = 64 * 1024

export type PageAttachmentDownload = { record: AttachmentRecord; stream: Readable }

/** Pièces jointes d'une page : mêmes règles de contenu, de taille et de service que celles d'un ticket. */
@Injectable()
export class PageAttachmentService {
  private readonly logger = new Logger(PageAttachmentService.name)

  constructor(
    private readonly attachments: PageAttachmentRepo,
    private readonly storage: AttachmentStorage,
    private readonly pages: PageService,
    private readonly authz: AuthzService,
    private readonly audit: AuditService,
    @Inject(APP_CONFIG) private readonly config: Pick<Env, 'ATTACHMENT_MAX_BYTES'>,
  ) {}

  async list(pageId: string): Promise<AttachmentView[]> {
    await this.pages.requireDocument(pageId)

    return this.attachments.list(pageId)
  }

  /** Range le fichier de la requête puis l'inscrit ; un échec après l'écriture efface le fichier. */
  async upload(caller: AuthzCaller, pageId: string, request: Request): Promise<AttachmentView> {
    await this.pages.requireWritableDocument(pageId)
    const declared = Number(request.headers['content-length'])
    if (declared > this.config.ATTACHMENT_MAX_BYTES + ENVELOPE_BYTES) {
      throw new PayloadTooLargeException('Fichier trop volumineux.')
    }
    const { fileName, stored } = await receiveUpload(
      request,
      this.storage,
      this.config.ATTACHMENT_MAX_BYTES,
    )
    try {
      const created = await this.attachments.create(pageId, caller.userId, {
        fileName,
        contentType: sniffType(stored.head),
        size: stored.size,
        sha256: stored.sha256,
        storageKey: stored.key,
      })
      if (created === null) {
        throw conflict('page_attachment_limit')
      }

      return created
    } catch (error) {
      await this.storage.remove(stored.key)
      throw error
    }
  }

  /** Ouvre le fichier d'une pièce jointe de la page ; avec `imageOnly`, seule une image raster commune se sert. */
  async open(pageId: string, id: string, imageOnly: boolean): Promise<PageAttachmentDownload> {
    await this.pages.requireDocument(pageId)
    const record = await this.attachments.find(pageId, id)
    if (record === null || (imageOnly && !isInlineImage(record.contentType))) {
      throw new NotFoundException()
    }
    try {
      return { record, stream: await this.storage.open(record.storageKey) }
    } catch (error) {
      if (error instanceof AttachmentMissingError) {
        this.logger.warn(`Fichier absent du stockage pour la pièce jointe ${record.id}`)
        throw new NotFoundException()
      }
      throw error
    }
  }

  /**
   * Supprime la pièce jointe : son déposant (avec `page.edit`) ou un porteur de `page.delete`. Refusée tant que le
   * contenu de la page l'affiche dans une image. Le geste d'un autre compte est audité ; le fichier est effacé après
   * la validation, un échec d'effacement est journalisé seulement.
   */
  async remove(caller: AuthzCaller, pageId: string, id: string): Promise<void> {
    await this.pages.requireWritableDocument(pageId)
    const record = await this.attachments.find(pageId, id)
    if (record === null) {
      throw new NotFoundException()
    }
    const keys = await this.authz.pageKeys(caller, { pageId })
    if (keys === null) {
      throw new NotFoundException()
    }
    const own = record.uploaderId === caller.userId
    if (!keys.has('page.delete') && !(own && keys.has('page.edit'))) {
      throw new ForbiddenException()
    }
    if (await this.attachments.isShown(pageId, id)) {
      throw conflict('attachment_in_use')
    }
    const storageKey = await this.attachments.remove(pageId, id)
    if (storageKey === null) {
      throw new NotFoundException()
    }
    await this.storage.remove(storageKey)
    if (!own) {
      await this.audit.record({
        actorId: caller.userId,
        action: 'attachment.moderate',
        targetType: 'attachment',
        targetId: id,
        data: { pageId, fileName: record.fileName, uploaderId: record.uploaderId },
      })
    }
  }
}
