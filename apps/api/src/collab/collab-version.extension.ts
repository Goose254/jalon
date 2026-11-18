/*
 * Suivi des modifications d'une page ouverte pour son historique : qui a contribué depuis la dernière version, et
 * quand une version doit être enregistrée (dernier éditeur parti, page restée inactive après des modifications).
 * Les contributeurs viennent du contexte que le serveur a posé sur la connexion ou sur l'écriture directe, jamais d'une
 * donnée envoyée par le client.
 */

// -- Imports bibliothèques --
import type { Extension, afterUnloadDocumentPayload, onChangePayload } from '@hocuspocus/server'
import { Logger } from '@nestjs/common'

// -- Imports internes --
import type { CollabVersionRepo, VersionOrigin } from './collab-version.repo.js'

type PageEdits = {
  contributors: Set<string>
  /** Vrai quand le contenu a changé depuis la dernière version. */
  dirty: boolean
  lastEditor: string | null
  timer: NodeJS.Timeout | null
}

const userOf = (context: unknown): string | null => {
  if (typeof context !== 'object' || context === null || !('userId' in context)) {
    return null
  }

  return typeof context.userId === 'string' ? context.userId : null
}

/** Une écriture du serveur qui ne compte pas comme une modification à versionner (la reprise d'une version). */
const isSilent = (context: unknown): boolean =>
  typeof context === 'object' && context !== null && 'silent' in context && context.silent === true

export class CollabVersionExtension implements Extension {
  readonly extensionName = 'jalon-versions'
  readonly priority = 50
  private readonly logger = new Logger(CollabVersionExtension.name)
  private readonly pages = new Map<string, PageEdits>()

  constructor(
    private readonly repo: CollabVersionRepo,
    private readonly idleMs: number,
  ) {}

  /** Note l'auteur de la modification et relance l'attente d'inactivité. */
  onChange(data: onChangePayload): Promise<void> {
    const userId = userOf(data.context)
    const edits = this.edits(data.documentName)
    if (userId !== null) {
      edits.contributors.add(userId)
    }
    if (!isSilent(data.context)) {
      edits.dirty = true
      edits.lastEditor = userId ?? edits.lastEditor
      this.rearm(data.documentName, edits)
    }

    return Promise.resolve()
  }

  /** Le dernier éditeur est parti et la page enregistrée : une version, s'il y a eu des modifications. */
  async afterUnloadDocument(data: afterUnloadDocumentPayload): Promise<void> {
    await this.flush(data.documentName, 'close')
    this.pages.delete(data.documentName)
  }

  /** Remet à zéro le suivi d'une page dont une version vient d'être prise ; rend les contributeurs jusque-là. */
  take(pageId: string): string[] {
    const edits = this.pages.get(pageId)
    if (edits === undefined) {
      return []
    }
    const contributors = [...edits.contributors]
    this.reset(edits)

    return contributors
  }

  /** Arrête les attentes en cours : à l'arrêt du serveur. */
  stop(): void {
    for (const edits of this.pages.values()) {
      if (edits.timer !== null) {
        clearTimeout(edits.timer)
        edits.timer = null
      }
    }
  }

  private edits(pageId: string): PageEdits {
    let edits = this.pages.get(pageId)
    if (edits === undefined) {
      edits = { contributors: new Set(), dirty: false, lastEditor: null, timer: null }
      this.pages.set(pageId, edits)
    }

    return edits
  }

  private rearm(pageId: string, edits: PageEdits): void {
    if (edits.timer !== null) {
      clearTimeout(edits.timer)
    }
    edits.timer = setTimeout(() => {
      edits.timer = null
      void this.flush(pageId, 'idle')
    }, this.idleMs)
    edits.timer.unref()
  }

  private reset(edits: PageEdits): void {
    if (edits.timer !== null) {
      clearTimeout(edits.timer)
      edits.timer = null
    }
    edits.contributors.clear()
    edits.dirty = false
    edits.lastEditor = null
  }

  /** Enregistre ce que la base garde de la page quand elle a changé depuis la dernière version ; ne lève jamais. */
  private async flush(pageId: string, origin: VersionOrigin): Promise<void> {
    const edits = this.pages.get(pageId)
    if (edits === undefined || !edits.dirty) {
      return
    }
    const meta = {
      origin,
      label: null,
      authorId: edits.lastEditor,
      contributors: [...edits.contributors],
    }
    this.reset(edits)
    try {
      await this.repo.createFromStored(pageId, meta)
    } catch (error) {
      this.logger.error(
        `Version de la page ${pageId} impossible : ${error instanceof Error ? error.message : 'erreur inattendue'}`,
      )
    }
  }
}
