// -- Imports bibliothèques --
import { emptyDocument } from '@jalon/editor'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { ExistingSpace } from './confluence-state.repo.js'
import type { SpaceTarget } from './confluence-types.js'
import type { Prisma } from '../../database/generated/client.js'
import { PrismaService } from '../../database/prisma.service.js'
import { rankFor } from '../../pages/page-rank.repo.js'
import { lockSpaceTree } from '../../pages/page-sql.repo.js'
import type { PagePlacement } from '../../pages/page.types.js'
import { indexPageTitle } from '../../search/search-index.repo.js'
import { recordRefs } from '../jira/jira-ref.repo.js'

export type NewImportedPage = {
  confluenceId: string
  /** `folder` crée un dossier ; une page par défaut. */
  kind?: 'page' | 'folder'
  title: string
  parentId: string | null
  authorId: string | null
  createdAt: Date | null
  /** La page sœur après laquelle se place la nouvelle ; `null` pour la première. */
  after: string | null
}

export type NewImportedAttachment = {
  confluenceId: string
  uploaderId: string | null
  fileName: string
  contentType: string
  size: number
  sha256: string
  storageKey: string
  createdAt: Date | null
}

/** Nombre maximal de pièces jointes d'une page, le même que celui des routes. */
export const PAGE_ATTACHMENT_LIMIT = 200

/**
 * Écritures de l'import Confluence hors du contenu des pages (qui passe par la co-édition) : espaces, lignes de pages,
 * pièces jointes et références externes. L'import n'accorde rien à personne : un espace autonome créé n'a aucun membre.
 */
@Injectable()
export class ConfluenceWriteRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** L'espace de Jalon de la cible : celui qui existe, ou un espace autonome neuf sans membre. */
  ensureSpace(
    source: string,
    confluenceSpaceId: string,
    target: Exclude<SpaceTarget, { kind: 'skip' }>,
    existing: ExistingSpace | null,
  ): Promise<{ id: string; created: boolean }> {
    return this.prisma.$transaction(async (tx) => {
      let id = existing?.id
      if (id === undefined) {
        if (target.kind !== 'space') {
          throw new Error('The target space does not exist.')
        }
        id = (
          await tx.space.create({
            data: { key: target.key, name: target.name, description: target.description },
            select: { id: true },
          })
        ).id
      }
      await recordRefs(tx, source, 'space', [{ externalId: confluenceSpaceId, entityId: id }])

      return { id, created: existing === null }
    })
  }

  /** Crée la ligne de la page ou du dossier, vide, à sa place parmi ses sœurs, avec ses dates ; renvoie son identifiant. */
  createPage(source: string, spaceId: string, input: NewImportedPage): Promise<string> {
    return this.prisma.$transaction(async (tx) => {
      await lockSpaceTree(tx, spaceId)
      const placements: PagePlacement[] = [
        input.after === null ? { at: 'top' } : { after: input.after },
        { at: 'bottom' },
      ]
      let rank: string | null = null
      for (const placement of placements) {
        rank ??= await rankFor(tx, spaceId, input.parentId, null, placement)
      }
      const page = await tx.page.create({
        data: {
          spaceId,
          parentId: input.parentId,
          rank: rank ?? '',
          title: input.title,
          kind: input.kind ?? 'page',
          contentJson: emptyDocument() as unknown as Prisma.InputJsonValue,
          authorId: input.authorId,
          lastEditorId: input.authorId,
          ...(input.createdAt === null
            ? {}
            : { createdAt: input.createdAt, updatedAt: input.createdAt }),
        },
        select: { id: true },
      })
      await indexPageTitle(tx, page.id, input.title)
      await recordRefs(tx, source, input.kind ?? 'page', [
        { externalId: input.confluenceId, entityId: page.id },
      ])

      return page.id
    })
  }

  /** Change le titre d'une page importée, dans la table et dans l'index de recherche. */
  async rename(pageId: string, title: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.page.update({ where: { id: pageId }, data: { title } })
      await indexPageTitle(tx, pageId, title)
    })
  }

  /**
   * Pose ce que la source dit de la page une fois son contenu écrit : dernier éditeur, dates, et la version importée
   * avec la date de modification posée, que l'import compare plus tard pour reconnaître une modification de Jalon.
   */
  async stamp(
    pageId: string,
    stamp: { sourceVersion: number; at: Date; createdAt: Date | null; editorId: string | null },
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.page.update({
        where: { id: pageId },
        data: {
          updatedAt: stamp.at,
          ...(stamp.createdAt === null ? {} : { createdAt: stamp.createdAt }),
          ...(stamp.editorId === null ? {} : { lastEditorId: stamp.editorId }),
        },
      })
      await tx.importedPage.upsert({
        where: { pageId },
        create: { pageId, sourceVersion: stamp.sourceVersion, stampedAt: stamp.at },
        update: { sourceVersion: stamp.sourceVersion, stampedAt: stamp.at },
      })
    })
  }

  /** Inscrit une pièce jointe rangée ; `null` quand la page a déjà le nombre maximal de pièces jointes. */
  createAttachment(
    source: string,
    pageId: string,
    input: NewImportedAttachment,
  ): Promise<string | null> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "page" WHERE "id" = ${pageId}::uuid FOR UPDATE`
      if ((await tx.pageAttachment.count({ where: { pageId } })) >= PAGE_ATTACHMENT_LIMIT) {
        return null
      }
      const row = await tx.pageAttachment.create({
        data: {
          pageId,
          uploaderId: input.uploaderId,
          fileName: input.fileName,
          contentType: input.contentType,
          size: input.size,
          sha256: input.sha256,
          storageKey: input.storageKey,
          ...(input.createdAt === null ? {} : { createdAt: input.createdAt }),
        },
        select: { id: true },
      })
      await recordRefs(tx, source, 'page-attachment', [
        { externalId: input.confluenceId, entityId: row.id },
      ])

      return row.id
    })
  }
}
