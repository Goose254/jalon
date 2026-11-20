// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { ImportedPageState } from './confluence-types.js'
import { PrismaService } from '../../database/prisma.service.js'
import { chunks } from '../jira/jira-write-context.js'

const BATCH = 500

/** Où va un espace : l'espace de Jalon qui porte déjà la clé, ou rien. */
export type ExistingSpace = { id: string; projectId: string | null }

/** Lectures de l'import Confluence : ce que Jalon a déjà, et ce que les références d'un passage précédent désignent. */
@Injectable()
export class ConfluenceStateRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** La base de connaissances du projet qui porte cette clé ; `null` quand le projet n'existe pas. */
  async knowledgeBase(projectKey: string): Promise<ExistingSpace | null> {
    const project = await this.prisma.project.findUnique({
      where: { key: projectKey },
      select: { space: { select: { id: true, projectId: true } } },
    })

    return project?.space ?? null
  }

  /** L'espace qui porte cette clé, projet ou autonome ; `null` quand la clé est libre. */
  spaceByKey(key: string): Promise<ExistingSpace | null> {
    return this.prisma.space.findUnique({ where: { key }, select: { id: true, projectId: true } })
  }

  /**
   * Les pages (ou les dossiers) déjà importés parmi ces identifiants Confluence : leur page de Jalon et, pour une
   * page, ce que l'import y a écrit. Un dossier n'a pas de version importée.
   */
  async pageStates(
    source: string,
    confluenceIds: readonly string[],
    kind: 'page' | 'folder' = 'page',
  ): Promise<Map<string, ImportedPageState>> {
    const states = new Map<string, ImportedPageState>()
    for (const batch of chunks(confluenceIds, BATCH)) {
      const refs = await this.prisma.externalRef.findMany({
        where: { source, kind, externalId: { in: batch } },
        select: { externalId: true, entityId: true },
      })
      const pages = await this.prisma.page.findMany({
        where: { id: { in: refs.map((ref) => ref.entityId) } },
        select: {
          id: true,
          updatedAt: true,
          imported: { select: { sourceVersion: true, stampedAt: true } },
        },
      })
      const byId = new Map(pages.map((page) => [page.id, page]))
      for (const ref of refs) {
        const page = byId.get(ref.entityId)
        if (page !== undefined) {
          states.set(ref.externalId, {
            pageId: page.id,
            sourceVersion: page.imported?.sourceVersion ?? null,
            stampedAt: page.imported?.stampedAt ?? null,
            updatedAt: page.updatedAt,
          })
        }
      }
    }

    return states
  }

  /** Les pièces jointes déjà importées parmi ces identifiants Confluence (la ligne existe encore). */
  async importedAttachments(
    source: string,
    confluenceIds: readonly string[],
  ): Promise<Set<string>> {
    const found = new Set<string>()
    for (const batch of chunks(confluenceIds, BATCH)) {
      const refs = await this.prisma.externalRef.findMany({
        where: { source, kind: 'page-attachment', externalId: { in: batch } },
        select: { externalId: true, entityId: true },
      })
      const rows = await this.prisma.pageAttachment.findMany({
        where: { id: { in: refs.map((ref) => ref.entityId) } },
        select: { id: true },
      })
      const alive = new Set(rows.map((row) => row.id))
      refs.filter((ref) => alive.has(ref.entityId)).forEach((ref) => found.add(ref.externalId))
    }

    return found
  }

  /** Les images rangées d'une page : nom d'affichage vers identifiant de pièce jointe, pour les types montrables. */
  async pageImages(pageId: string, inlineTypes: readonly string[]): Promise<Map<string, string>> {
    const rows = await this.prisma.pageAttachment.findMany({
      where: { pageId, contentType: { in: [...inlineTypes] } },
      select: { id: true, fileName: true },
      orderBy: { createdAt: 'asc' },
    })

    return new Map(rows.map((row) => [row.fileName, row.id]))
  }

  /** Les clés de ticket de cette liste qui existent dans Jalon, tous projets confondus. */
  async existingIssueKeys(
    keys: readonly { projectKey: string; number: number }[],
  ): Promise<Set<string>> {
    const byProject = new Map<string, number[]>()
    for (const { projectKey, number } of keys) {
      byProject.set(projectKey, [...(byProject.get(projectKey) ?? []), number])
    }
    const found = new Set<string>()
    for (const [projectKey, numbers] of byProject) {
      const rows = await this.prisma.issue.findMany({
        where: { project: { key: projectKey }, number: { in: numbers } },
        select: { number: true },
      })
      rows.forEach((row) => found.add(`${projectKey}-${row.number}`))
    }

    return found
  }
}
