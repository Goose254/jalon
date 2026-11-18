/*
 * Stockage des pages ouvertes en co-édition : l'état Yjs est chargé depuis `page_ydoc` (ou amorcé depuis le dernier
 * contenu de la page) et enregistré avec le contenu dérivé, en une transaction. Une page amorcée est inscrite aussitôt :
 * un second amorçage donnerait un état différent, que la fusion avec celui d'un client dupliquerait.
 */

// -- Imports bibliothèques --
import type { Extension, onLoadDocumentPayload, onStoreDocumentPayload } from '@hocuspocus/server'
import { emptyDocument, parsePageDocument, referencedAttachmentIds } from '@jalon/editor'
import { COLLAB_CLOSE } from '@jalon/shared'
import { Logger } from '@nestjs/common'
import * as Y from 'yjs'

// -- Imports internes --
import { deriveDocument, writeDocument } from './collab-derive.js'
import type { Derived } from './collab-derive.js'
import type { CollabRepo } from './collab.repo.js'

const editorOf = (context: unknown): string | null => {
  if (typeof context !== 'object' || context === null || !('userId' in context)) {
    return null
  }

  return typeof context.userId === 'string' ? context.userId : null
}

export class CollabStorageExtension implements Extension {
  readonly extensionName = 'jalon-storage'
  readonly priority = 100
  private readonly logger = new Logger(CollabStorageExtension.name)
  private readonly failures = new Map<string, unknown>()

  /** `onStored` est appelé après chaque enregistrement d'un contenu valide ; son échec ne remet pas l'enregistrement en cause. */
  constructor(
    private readonly repo: CollabRepo,
    private readonly onStored: (pageId: string, editorId: string | null) => Promise<void> = () =>
      Promise.resolve(),
  ) {}

  /** Charge l'état de la page ; une page qui n'existe plus ne s'ouvre pas. */
  async onLoadDocument(data: onLoadDocumentPayload): Promise<void> {
    const stored = await this.repo.content(data.documentName)
    if (stored === null) {
      throw { code: COLLAB_CLOSE.forbidden, reason: 'page' }
    }
    if (stored.state !== null) {
      Y.applyUpdate(data.document, stored.state)

      return
    }
    const parsed = parsePageDocument(stored.json)
    writeDocument(data.document, parsed.ok ? parsed.document : emptyDocument())
    await this.repo.seed(data.documentName, Y.encodeStateAsUpdate(data.document))
  }

  /**
   * Enregistre l'état, le JSON dérivé sur une copie, son texte et le dernier éditeur. Quand l'état ne donne pas un
   * document valide, l'état est gardé tout de même, le dernier JSON valide reste et la page est signalée.
   */
  async onStoreDocument(data: onStoreDocumentPayload): Promise<void> {
    try {
      const state = Y.encodeStateAsUpdate(data.document)
      const derived = await this.checkedImages(data.documentName, deriveDocument(state))
      if (!derived.ok) {
        this.logger.warn(`Contenu de la page ${data.documentName} refusé : ${derived.reason}`)
      }
      const editorId = editorOf(data.lastContext)
      const stored = await this.repo.store(data.documentName, {
        state,
        json: derived.ok ? derived.document : null,
        text: derived.ok ? derived.text : '',
        editorId,
      })
      this.failures.delete(data.documentName)
      if (stored && derived.ok) {
        await this.onStored(data.documentName, editorId)
      }
    } catch (error) {
      this.failures.set(data.documentName, error)
      throw error
    }
  }

  /** Un document dont une image ne désigne pas une image de la page n'est pas valide : la page est signalée. */
  private async checkedImages(pageId: string, derived: Derived): Promise<Derived> {
    if (!derived.ok) {
      return derived
    }
    const ids = referencedAttachmentIds(derived.document)
    if (ids.length === 0 || (await this.repo.usableImages(pageId, ids)).size === ids.length) {
      return derived
    }

    return { ok: false, reason: 'image' }
  }

  /** Vrai quand le dernier enregistrement de la page a échoué (Hocuspocus garde l'erreur pour lui). */
  hasFailed(pageId: string): boolean {
    return this.failures.has(pageId)
  }

  /** Oublie l'échec d'une page avant une nouvelle écriture. */
  clearFailure(pageId: string): void {
    this.failures.delete(pageId)
  }
}
