// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { PageRelationView } from './page-relation.types.js'
import { Prisma } from '../database/generated/client.js'
import { PrismaService } from '../database/prisma.service.js'
import { readablePage } from '../pages/page-sql.repo.js'
import type { ReadableScope } from '../pages/page-sql.repo.js'
import { toPageLink } from '../references/reference.repo.js'
import type { PageRow } from '../references/reference.repo.js'

/** Au plus ce nombre de liens servis pour une page. */
export const RELATIONS_LIMIT = 200

type PageSide = PageRow & { relationId: string; note: string; createdAt: Date }

type IssueSide = {
  relationId: string
  note: string
  createdAt: Date
  id: string
  title: string
  number: number
  projectId: string
  projectKey: string
}

/** Résultat d'un ajout : le lien créé, ou `exists` quand la paire est déjà liée. */
export type AddResult = { kind: 'created'; id: string } | { kind: 'exists' }

/** L'autre bout d'un lien entre deux pages, vu de la page `id`. */
const other = (id: string): Prisma.Sql =>
  Prisma.sql`CASE WHEN r."page_a_id" = ${id}::uuid THEN r."page_b_id" ELSE r."page_a_id" END`

/**
 * Liens explicites entre pages et vers des tickets. Chaque lecture et chaque suppression juge l'autre bout dans la
 * requête : un bout caché ou archivé n'est ni servi ni compté, et ne se distingue pas d'un lien inconnu.
 */
@Injectable()
export class PageRelationRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Les liens de la page dont l'autre bout est lisible, du plus ancien au plus récent. */
  async list(
    pageId: string,
    scope: ReadableScope,
    projectIds: readonly string[],
    userId: string,
  ): Promise<PageRelationView[]> {
    const [pages, issues] = await Promise.all([
      this.prisma.$queryRaw<PageSide[]>`
        SELECT r."id" AS "relationId", r."note", r."created_at" AS "createdAt",
          p."id", p."title", p."kind" AS "pageKind", p."icon", p."icon_color" AS "iconColor",
          s."id" AS "spaceId", s."key" AS "spaceKey"
        FROM "page_relation" r
        JOIN "page" p ON p."id" = ${other(pageId)} JOIN "space" s ON s."id" = p."space_id"
        WHERE r."page_b_id" IS NOT NULL AND (r."page_a_id" = ${pageId}::uuid OR r."page_b_id" = ${pageId}::uuid)
          AND ${readablePage('p', scope, userId)}
        ORDER BY r."created_at", r."id" LIMIT ${RELATIONS_LIMIT}`,
      this.prisma.$queryRaw<IssueSide[]>`
        SELECT r."id" AS "relationId", r."note", r."created_at" AS "createdAt",
          i."id", i."title", i."number", i."project_id" AS "projectId", pr."key" AS "projectKey"
        FROM "page_relation" r
        JOIN "issue" i ON i."id" = r."issue_id" JOIN "project" pr ON pr."id" = i."project_id"
        WHERE r."page_a_id" = ${pageId}::uuid AND i."project_id" = ANY(${[...projectIds]}::uuid[])
        ORDER BY r."created_at", r."id" LIMIT ${RELATIONS_LIMIT}`,
    ])
    const views: PageRelationView[] = [
      ...pages.map((row) => ({
        id: row.relationId,
        note: row.note,
        createdAt: row.createdAt,
        target: toPageLink(row),
      })),
      ...issues.map((row) => ({
        id: row.relationId,
        note: row.note,
        createdAt: row.createdAt,
        target: {
          kind: 'issue' as const,
          id: row.id,
          key: `${row.projectKey}-${row.number}`,
          title: row.title,
          projectId: row.projectId,
          number: row.number,
        },
      })),
    ]

    return views
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id))
      .slice(0, RELATIONS_LIMIT)
  }

  /** Vrai quand la page `id` est lisible par la personne (espace, archivage, restrictions). */
  async pageReadable(id: string, scope: ReadableScope, userId: string): Promise<boolean> {
    const rows = await this.prisma.$queryRaw<{ found: number }[]>`
      SELECT 1 AS found FROM "page" p WHERE p."id" = ${id}::uuid AND ${readablePage('p', scope, userId)}`

    return rows.length > 0
  }

  /** Lie deux pages (la paire rangée dans l'ordre des identifiants) ou une page à un ticket. */
  async add(
    pageId: string,
    target: { pageId: string } | { issueId: string },
    note: string,
    userId: string,
  ): Promise<AddResult> {
    const ends =
      'pageId' in target
        ? pageId < target.pageId
          ? { pageAId: pageId, pageBId: target.pageId }
          : { pageAId: target.pageId, pageBId: pageId }
        : { pageAId: pageId, issueId: target.issueId }
    try {
      const row = await this.prisma.pageRelation.create({
        data: { ...ends, note, createdById: userId },
        select: { id: true },
      })

      return { kind: 'created', id: row.id }
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        return { kind: 'exists' }
      }
      throw error
    }
  }

  /** Les lignes d'un lien tel que la personne le lit, par identifiant ; `null` quand il est absent ou caché. */
  async findReadable(
    relationId: string,
    pageId: string,
    scope: ReadableScope,
    projectIds: readonly string[],
    userId: string,
  ): Promise<{ id: string } | null> {
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT r."id" FROM "page_relation" r
      WHERE r."id" = ${relationId}::uuid AND (
        (r."page_a_id" = ${pageId}::uuid AND r."issue_id" IS NOT NULL AND EXISTS (
          SELECT 1 FROM "issue" i WHERE i."id" = r."issue_id" AND i."project_id" = ANY(${[...projectIds]}::uuid[])))
        OR (r."page_b_id" IS NOT NULL AND (r."page_a_id" = ${pageId}::uuid OR r."page_b_id" = ${pageId}::uuid)
          AND EXISTS (SELECT 1 FROM "page" p WHERE p."id" = ${other(pageId)} AND ${readablePage('p', scope, userId)})))`

    return rows[0] ?? null
  }

  async remove(relationId: string): Promise<void> {
    await this.prisma.pageRelation.deleteMany({ where: { id: relationId } })
  }
}
