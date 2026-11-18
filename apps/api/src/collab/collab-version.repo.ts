// -- Imports bibliothèques --
import { Inject, Injectable } from '@nestjs/common'

// -- Imports internes --
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { Prisma } from '../database/generated/client.js'
import { PrismaService } from '../database/prisma.service.js'

export type VersionOrigin = 'close' | 'idle' | 'manual' | 'restore'

/** Ce qu'une version enregistre en plus du contenu : d'où elle vient, son nom éventuel et ses auteurs. */
export type VersionMeta = {
  origin: VersionOrigin
  label: string | null
  authorId: string | null
  contributors: readonly string[]
}

/** Le contenu d'une version : l'état Yjs et le document dérivé qui lui correspond. */
export type VersionContent = { state: Uint8Array; json: unknown }

/** Résultat d'un enregistrement : la version, créée ou, quand rien n'a changé, la dernière déjà là. */
export type VersionOutcome = { id: string; sequence: number; created: boolean }

/** Écriture de l'historique d'une page : numérotation par page, rien d'enregistré sans changement, plafond. */
@Injectable()
export class CollabVersionRepo {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(APP_CONFIG) private readonly config: Pick<Env, 'PAGE_VERSION_MAX'>,
  ) {}

  /**
   * Enregistre le contenu comme nouvelle version, sauf s'il est identique à la dernière : un nom donné est alors
   * posé sur celle-ci. Renvoie `null` quand la page n'existe plus.
   */
  async create(
    pageId: string,
    content: VersionContent,
    meta: VersionMeta,
  ): Promise<VersionOutcome | null> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`page-version:${pageId}`}, 0))`
        const latest = await tx.pageVersion.findFirst({
          where: { pageId },
          orderBy: { sequence: 'desc' },
          select: { id: true, sequence: true },
        })
        const json = JSON.stringify(content.json)
        if (latest !== null) {
          const same = await tx.$queryRaw<{ found: number }[]>`
            SELECT 1 AS found FROM "page_version"
            WHERE "id" = ${latest.id}::uuid AND "content_json" = ${json}::jsonb`
          if (same.length > 0) {
            if (meta.label !== null) {
              await tx.pageVersion.update({ where: { id: latest.id }, data: { label: meta.label } })
            }

            return { id: latest.id, sequence: latest.sequence, created: false }
          }
        }
        const created = await tx.pageVersion.create({
          data: {
            pageId,
            sequence: (latest?.sequence ?? 0) + 1,
            state: Buffer.from(content.state),
            contentJson: content.json as Prisma.InputJsonValue,
            contributors: [...new Set(meta.contributors)].sort(),
            label: meta.label,
            origin: meta.origin,
            authorId: meta.authorId,
          },
          select: { id: true, sequence: true },
        })
        await this.prune(tx, pageId, created.id)

        return { ...created, created: true }
      })
    } catch (error) {
      // Page supprimée ou auteur disparu entre-temps : il n'y a plus rien à garder.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
        return null
      }
      throw error
    }
  }

  /**
   * Enregistre ce que la page a en base : l'état Yjs et le dernier JSON valide. `null` quand la page n'existe plus,
   * n'a pas d'état ou porte un contenu signalé.
   */
  async createFromStored(pageId: string, meta: VersionMeta): Promise<VersionOutcome | null> {
    const page = await this.prisma.page.findUnique({
      where: { id: pageId },
      select: { contentJson: true, contentFlagged: true, ydoc: { select: { state: true } } },
    })
    if (page === null || page.contentFlagged || page.ydoc === null) {
      return null
    }

    return this.create(pageId, { state: page.ydoc.state, json: page.contentJson }, meta)
  }

  /** Supprime les versions sans nom les plus anciennes au-delà du plafond, sans jamais toucher à la nouvelle. */
  private async prune(tx: Prisma.TransactionClient, pageId: string, keepId: string): Promise<void> {
    await tx.$executeRaw`
      DELETE FROM "page_version" WHERE "id" IN (
        SELECT v."id" FROM "page_version" v
        WHERE v."page_id" = ${pageId}::uuid AND v."label" IS NULL AND v."id" <> ${keepId}::uuid
        ORDER BY v."sequence" ASC
        LIMIT GREATEST((SELECT count(*) FROM "page_version" WHERE "page_id" = ${pageId}::uuid) - ${this.config.PAGE_VERSION_MAX}, 0)
      )`
  }
}
