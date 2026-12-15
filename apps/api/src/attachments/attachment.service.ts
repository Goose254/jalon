// -- Imports bibliothèques --
import { Readable } from 'node:stream'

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
import {
  AttachmentStorage,
  AttachmentMissingError,
  UploadTooLargeError,
} from './attachment-storage.js'
import { AttachmentRepo } from './attachment.repo.js'
import { ATTACHMENTS_MAX } from './attachment.types.js'
import type { AttachmentRecord, AttachmentView } from './attachment.types.js'
import { displayFileName } from './file-name.js'
import { receiveUpload } from './multipart.js'
import { sniffType } from './sniff.js'
import { AuditService } from '../audit/audit.service.js'
import { AuthzService } from '../authz/authz.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { conflict } from '../authz/conflict.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { IssueRepo } from '../issues/issue.repo.js'
import type { IssueView } from '../issues/issue.types.js'

/** Marge de l'enveloppe multipart (bornes, en-têtes de partie) au-dessus de la taille du fichier. */
const ENVELOPE_BYTES = 64 * 1024

export type AttachmentDownload = { record: AttachmentRecord; stream: Readable }

/** Pièces jointes d'un ticket : envoi, liste, lecture du contenu et suppression. */
@Injectable()
export class AttachmentService {
  private readonly logger = new Logger(AttachmentService.name)

  constructor(
    private readonly attachments: AttachmentRepo,
    private readonly storage: AttachmentStorage,
    private readonly issues: IssueRepo,
    private readonly authz: AuthzService,
    private readonly audit: AuditService,
    @Inject(APP_CONFIG) private readonly config: Pick<Env, 'ATTACHMENT_MAX_BYTES'>,
  ) {}

  async list(projectId: string, number: number): Promise<AttachmentView[]> {
    return this.attachments.list((await this.issue(projectId, number)).id)
  }

  /** Range le fichier de la requête puis l'inscrit ; un échec après l'écriture efface le fichier. */
  async upload(
    caller: AuthzCaller,
    projectId: string,
    number: number,
    request: Request,
  ): Promise<AttachmentView> {
    const issue = await this.issue(projectId, number)
    if (issue.archivedAt !== null) {
      throw conflict('issue_archived')
    }
    if (issue.attachmentCount >= ATTACHMENTS_MAX) {
      throw conflict('attachment_limit')
    }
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
      const created = await this.attachments.create(issue.id, caller.userId, {
        fileName,
        contentType: sniffType(stored.head),
        size: stored.size,
        sha256: stored.sha256,
        storageKey: stored.key,
      })
      if (created === null) {
        throw conflict('attachment_limit')
      }

      return created
    } catch (error) {
      await this.storage.remove(stored.key)
      throw error
    }
  }

  /**
   * Range un fichier déjà en mémoire (une pièce jointe d'un courriel reçu) avec les mêmes règles qu'un envoi : ticket
   * actif, nombre de pièces jointes, taille, nom nettoyé, type reconnu d'après le contenu. Le droit `issue.attach` est
   * vérifié par l'appelant. Rend un motif de refus au lieu de lever.
   */
  async attachData(
    caller: AuthzCaller,
    projectId: string,
    number: number,
    declaredName: string,
    data: Buffer,
  ): Promise<AttachmentView | 'archived' | 'limit' | 'too_large'> {
    const issue = await this.issue(projectId, number)
    if (issue.archivedAt !== null) {
      return 'archived'
    }
    if (issue.attachmentCount >= ATTACHMENTS_MAX) {
      return 'limit'
    }
    if (data.length > this.config.ATTACHMENT_MAX_BYTES) {
      return 'too_large'
    }
    let stored
    try {
      stored = await this.storage.save(Readable.from([data]), this.config.ATTACHMENT_MAX_BYTES)
    } catch (error) {
      if (error instanceof UploadTooLargeError) {
        return 'too_large'
      }
      throw error
    }
    try {
      const created = await this.attachments.create(issue.id, caller.userId, {
        fileName: displayFileName(declaredName),
        contentType: sniffType(stored.head),
        size: stored.size,
        sha256: stored.sha256,
        storageKey: stored.key,
      })
      if (created === null) {
        await this.storage.remove(stored.key)

        return 'limit'
      }

      return created
    } catch (error) {
      await this.storage.remove(stored.key)
      throw error
    }
  }

  /** Ouvre le fichier d'une pièce jointe du ticket ; un fichier disparu du stockage répond 404. */
  async open(projectId: string, number: number, id: string): Promise<AttachmentDownload> {
    const record = await this.require(await this.issue(projectId, number), id)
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
   * Supprime la pièce jointe : son déposant (avec `issue.attach`) ou un porteur de `issue.edit.any`. Le geste d'un autre
   * compte est audité. Le fichier est effacé après la validation ; un échec d'effacement est journalisé seulement.
   */
  async remove(caller: AuthzCaller, projectId: string, number: number, id: string): Promise<void> {
    const issue = await this.issue(projectId, number)
    if (issue.archivedAt !== null) {
      throw conflict('issue_archived')
    }
    const record = await this.require(issue, id)
    const keys = await this.authz.keysAt(caller, { projectId })
    const own = record.uploaderId === caller.userId
    if (!keys.has('issue.edit.any') && !(own && keys.has('issue.attach'))) {
      throw new ForbiddenException()
    }
    const storageKey = await this.attachments.remove(issue.id, id, caller.userId)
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
        data: {
          projectId,
          issueId: issue.id,
          fileName: record.fileName,
          uploaderId: record.uploaderId,
        },
      })
    }
  }

  private async require(issue: IssueView, id: string): Promise<AttachmentRecord> {
    const record = await this.attachments.find(issue.id, id)
    if (record === null) {
      throw new NotFoundException()
    }

    return record
  }

  private async issue(projectId: string, number: number): Promise<IssueView> {
    const issue = await this.issues.findByNumber(projectId, number)
    if (issue === null) {
      throw new NotFoundException()
    }

    return issue
  }
}
