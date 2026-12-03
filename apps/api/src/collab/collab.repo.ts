// -- Imports bibliothèques --
import { parsePageDocument } from '@jalon/editor'
import type { PageDocument } from '@jalon/editor'
import type { AvatarRef } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { INLINE_TYPES } from '../attachments/download.js'
import { Prisma } from '../database/generated/client.js'
import { PrismaService } from '../database/prisma.service.js'
import { USER_REF_SELECT, toUserRef } from '../identity/user-ref.js'
import { OutboxWriter } from '../outbox/outbox-writer.repo.js'
import { syncPageReferences } from '../references/reference-index.repo.js'
import { indexPageBody } from '../search/search-index.repo.js'

/** Essais d'un enregistrement qui se heurte à une autre transaction, et attente avant le suivant. */
const STORE_ATTEMPTS = 3
const STORE_RETRY_MS = 50

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Ce que la co-édition lit de l'état d'une page : elle-même et son espace, archivés ou non. */
export type PageLiveState = { archived: boolean; spaceArchived: boolean; folder: boolean }

/** Contenu stocké d'une page : l'état Yjs s'il existe, et le dernier JSON valide. */
export type StoredContent = { state: Uint8Array | null; json: unknown }

/** Ce qu'un enregistrement écrit : l'état, et le contenu dérivé quand il est valide (sinon la page est signalée). */
export type ContentSnapshot = {
  state: Uint8Array
  /** Document valide dérivé de l'état, ou `null` quand l'état ne donne pas un document valide. */
  json: unknown
  text: string
  editorId: string | null
}

/** Lectures et écritures de la co-édition sur les tables `page` et `page_ydoc`. */
@Injectable()
export class CollabRepo {
  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxWriter,
  ) {}

  /** L'état de la page, ou `null` quand elle n'existe pas. */
  async liveState(pageId: string): Promise<PageLiveState | null> {
    if (!UUID.test(pageId)) {
      return null
    }
    const page = await this.prisma.page.findUnique({
      where: { id: pageId },
      select: { archivedAt: true, kind: true, space: { select: { archivedAt: true } } },
    })

    return page === null
      ? null
      : {
          archived: page.archivedAt !== null,
          spaceArchived: page.space.archivedAt !== null,
          folder: page.kind === 'folder',
        }
  }

  /** Le contenu stocké de la page, ou `null` quand elle n'existe pas. */
  async content(pageId: string): Promise<StoredContent | null> {
    const page = await this.prisma.page.findUnique({
      where: { id: pageId },
      select: { contentJson: true, ydoc: { select: { state: true } } },
    })

    return page === null ? null : { state: page.ydoc?.state ?? null, json: page.contentJson }
  }

  /** Inscrit l'état de départ d'une page qui n'en a pas ; sans effet quand un état existe déjà. */
  async seed(pageId: string, state: Uint8Array): Promise<void> {
    await this.prisma.pageYdoc.createMany({
      data: [{ pageId, state: Buffer.from(state) }],
      skipDuplicates: true,
    })
  }

  /**
   * Enregistre l'état et son contenu dérivé en une transaction, avec l'événement `page.updated` quand le contenu est
   * valide. Quand le contenu ne se dérive pas en un document valide, le dernier JSON valide reste et la page est signalée. Renvoie `false` quand la page n'existe plus.
   */
  async store(pageId: string, snapshot: ContentSnapshot, attempt = 1): Promise<boolean> {
    const valid = snapshot.json !== null
    const buffer = Buffer.from(snapshot.state)
    try {
      await this.outbox.transaction(async (tx) => {
        await tx.pageYdoc.upsert({
          where: { pageId },
          create: { pageId, state: buffer },
          update: { state: buffer, updatedAt: new Date() },
        })
        await tx.page.update({
          where: { id: pageId },
          data: {
            contentFlagged: !valid,
            ...(valid
              ? {
                  contentJson: snapshot.json as Prisma.InputJsonValue,
                  contentText: snapshot.text,
                }
              : {}),
            ...(snapshot.editorId === null ? {} : { lastEditorId: snapshot.editorId }),
          },
        })
        if (valid) {
          await indexPageBody(tx, pageId, snapshot.text)
          const parsed = parsePageDocument(snapshot.json)
          if (parsed.ok) {
            await syncPageReferences(tx, pageId, parsed.document as PageDocument)
          }
          await this.outbox.write(tx, {
            name: 'page.updated',
            pageId,
            actor: snapshot.editorId === null ? null : { kind: 'user', id: snapshot.editorId },
          })
        }
      })

      return true
    } catch (error) {
      const code = error instanceof Prisma.PrismaClientKnownRequestError ? error.code : null
      // Page supprimée pendant qu'elle était ouverte : plus rien à enregistrer.
      if (code === 'P2025') {
        return false
      }
      // Clé étrangère : le dernier éditeur n'existe plus (on enregistre sans lui) ou la page a disparu.
      if (code === 'P2003') {
        return snapshot.editorId === null
          ? false
          : this.store(pageId, { ...snapshot, editorId: null })
      }
      // Conflit d'écriture ou verrou mortel avec une autre transaction : l'état se réécrit en entier, on réessaie.
      if (code === 'P2034' && attempt < STORE_ATTEMPTS) {
        await new Promise((resolve) => setTimeout(resolve, STORE_RETRY_MS * attempt))

        return this.store(pageId, snapshot, attempt + 1)
      }
      throw error
    }
  }

  /** Parmi ces pièces jointes, celles qui sont des images communes rattachées à la page. */
  async usableImages(pageId: string, ids: readonly string[]): Promise<Set<string>> {
    const rows = await this.prisma.pageAttachment.findMany({
      where: { pageId, id: { in: [...ids] }, contentType: { in: [...INLINE_TYPES] } },
      select: { id: true },
    })

    return new Set(rows.map((row) => row.id))
  }

  /** L'avatar d'un compte ; les initiales quand il n'existe plus. */
  async avatar(userId: string): Promise<AvatarRef> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: USER_REF_SELECT,
    })

    return user === null ? { kind: 'initials' } : toUserRef(user).avatar
  }

  /** Le nom d'affichage d'un compte, ou `null`. */
  async displayName(userId: string): Promise<string | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { displayName: true },
    })

    return user?.displayName ?? null
  }
}
