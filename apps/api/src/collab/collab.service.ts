// -- Imports bibliothèques --
import { parsePageDocument, referencedAttachmentIds, withoutImages } from '@jalon/editor'
import type { PageDocument } from '@jalon/editor'
import { COLLAB_RESTORED_SIGNAL } from '@jalon/shared'
import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common'
import * as Y from 'yjs'

// -- Imports internes --
import { deriveDocument, writeDocument } from './collab-derive.js'
import { CollabVersionRepo } from './collab-version.repo.js'
import { CollabRepo } from './collab.repo.js'
import { CollabServer } from './collab.server.js'
import type { CollabWriteContext } from './collab.types.js'
import { PageContentWriter } from './page-content-writer.js'
import type { ApplyContentOptions } from './page-content-writer.js'
import { PageVersionWriter } from './page-version-writer.js'
import type { SnapshotOutcome } from './page-version-writer.js'
import { conflict } from '../authz/conflict.js'

/** Écritures du serveur sur le contenu d'une page, par une connexion directe au document collaboratif. */
@Injectable()
export class CollabService extends PageContentWriter implements PageVersionWriter {
  constructor(
    private readonly server: CollabServer,
    private readonly repo: CollabRepo,
    private readonly versions: CollabVersionRepo,
  ) {
    super()
  }

  /**
   * Ouvre le document (le charge s'il ne l'est pas), y applique le contenu par différence avec l'état courant, puis
   * l'enregistre aussitôt. L'appelant a déjà contrôlé les droits : la connexion directe n'en applique aucun.
   */
  async applyContent(
    pageId: string,
    actor: { userId: string | null },
    content: PageDocument,
    options: ApplyContentOptions = {},
  ): Promise<void> {
    const parsed = parsePageDocument(content)
    if (!parsed.ok) {
      throw new BadRequestException('Requête invalide.')
    }
    const document = await this.checkedImages(pageId, parsed.document, options.sanitize === true)
    const context: CollabWriteContext = {
      ...(actor.userId === null ? {} : { userId: actor.userId }),
      direct: true,
      ...(options.silent === true ? { silent: true } : {}),
    }
    this.server.storage.clearFailure(pageId)
    const direct = await this.server.hocuspocus.openDirectConnection(pageId, context)
    try {
      await direct.transact((live) => writeDocument(live, document))
      if (options.announceRestore === true) {
        // La mise à jour part avant le signal : les éditeurs reçoivent le contenu, puis vident leur historique.
        direct.document?.flush()
        direct.document?.broadcastStateless(COLLAB_RESTORED_SIGNAL)
      }
    } finally {
      await direct.disconnect()
    }
    // Hocuspocus garde pour lui l'erreur d'un enregistrement qui échoue : la route ne répond pas « fait » à tort.
    if (this.server.storage.hasFailed(pageId)) {
      throw new ServiceUnavailableException()
    }
  }

  /**
   * Prend une version de l'état courant du document, enregistrements en attente compris : le document est ouvert (ou
   * rejoint s'il l'est déjà) le temps d'en lire l'état.
   */
  async snapshot(
    pageId: string,
    input: { origin: 'manual' | 'restore'; label: string | null; authorId: string | null },
  ): Promise<SnapshotOutcome | null> {
    if ((await this.repo.liveState(pageId)) === null) {
      return null
    }
    // Lecture seule : sans compte dans le contexte, l'enregistrement qui suit ne change ni éditeur ni contributeurs.
    const direct = await this.server.hocuspocus.openDirectConnection(pageId, { direct: true })
    let state: Uint8Array
    try {
      state = Y.encodeStateAsUpdate(direct.document as Y.Doc)
    } finally {
      await direct.disconnect()
    }
    const derived = deriveDocument(state)
    if (!derived.ok) {
      throw conflict('content_flagged')
    }

    return this.versions.create(
      pageId,
      { state, json: derived.document },
      {
        origin: input.origin,
        label: input.label,
        authorId: input.authorId,
        contributors: this.server.versions.take(pageId),
      },
    )
  }

  /** Le document dont chaque image désigne une image de la page ; sinon la requête est refusée, ou l'image retirée avec `sanitize`. */
  private async checkedImages(
    pageId: string,
    document: PageDocument,
    sanitize: boolean,
  ): Promise<PageDocument> {
    const ids = referencedAttachmentIds(document)
    if (ids.length === 0) {
      return document
    }
    const usable = await this.repo.usableImages(pageId, ids)
    if (usable.size === ids.length) {
      return document
    }
    if (!sanitize) {
      throw new BadRequestException('Requête invalide.')
    }

    return withoutImages(document, usable)
  }
}
