// -- Imports bibliothèques --
import { parsePageDocument } from '@jalon/editor'
import type { PageDocument } from '@jalon/editor'
import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common'

// -- Imports internes --
import { writeDocument } from './collab-derive.js'
import { CollabServer } from './collab.server.js'
import type { CollabWriteContext } from './collab.types.js'
import { PageContentWriter } from './page-content-writer.js'

/** Écritures du serveur sur le contenu d'une page, par une connexion directe au document collaboratif. */
@Injectable()
export class CollabService extends PageContentWriter {
  constructor(private readonly server: CollabServer) {
    super()
  }

  /**
   * Ouvre le document (le charge s'il ne l'est pas), y applique le contenu par différence avec l'état courant, puis
   * l'enregistre aussitôt. L'appelant a déjà contrôlé les droits : la connexion directe n'en applique aucun.
   */
  async applyContent(
    pageId: string,
    actor: { userId: string },
    content: PageDocument,
  ): Promise<void> {
    const parsed = parsePageDocument(content)
    if (!parsed.ok) {
      throw new BadRequestException('Requête invalide.')
    }
    const context: CollabWriteContext = { userId: actor.userId, direct: true }
    this.server.storage.clearFailure(pageId)
    const direct = await this.server.hocuspocus.openDirectConnection(pageId, context)
    try {
      await direct.transact((document) => writeDocument(document, parsed.document))
    } finally {
      await direct.disconnect()
    }
    // Hocuspocus garde pour lui l'erreur d'un enregistrement qui échoue : la route ne répond pas « fait » à tort.
    if (this.server.storage.hasFailed(pageId)) {
      throw new ServiceUnavailableException()
    }
  }
}
