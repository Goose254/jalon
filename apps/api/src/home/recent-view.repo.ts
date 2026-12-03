// -- Imports bibliothèques --
import type { RecentKind } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { HomeRecent } from './home.types.js'
import { PrismaService } from '../database/prisma.service.js'
import { readablePage } from '../pages/page-sql.repo.js'
import type { ReadableScope } from '../pages/page-sql.repo.js'

/** Consultations gardées au plus par personne. */
export const RECENTS_KEPT = 30

/** Une consultation n'est réécrite qu'après ce délai, en minutes : un va-et-vient ne martèle pas la base. */
export const RECENT_REWRITE_MINUTES = 5

type IssueRow = {
  id: string
  number: number
  title: string
  viewed_at: Date
  project_id: string
  project_key: string
  project_name: string
  status_id: string
  status_name: string
  status_category: 'todo' | 'in_progress' | 'done'
}

type PageRow = {
  id: string
  title: string
  viewed_at: Date
  space_id: string
  space_key: string
}

/**
 * Les tickets et pages ouverts récemment par une personne, dans une petite table bornée. La lecture joint la cible
 * et juge sa lisibilité à ce moment : ce qui a disparu ou est devenu illisible n'y figure plus, sans erreur.
 */
@Injectable()
export class RecentViewRepo {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Note l'ouverture ; sans effet quand la même cible a été notée il y a moins de `RECENT_REWRITE_MINUTES` minutes.
   * Une écriture réelle ramène la liste à `RECENTS_KEPT` lignes.
   */
  async record(userId: string, kind: RecentKind, targetId: string): Promise<void> {
    const written = await this.prisma.$executeRaw`
      INSERT INTO "recent_view" ("user_id", "kind", "target_id", "viewed_at")
      VALUES (${userId}::uuid, ${kind}::recent_view_kind, ${targetId}::uuid, now())
      ON CONFLICT ("user_id", "kind", "target_id") DO UPDATE SET "viewed_at" = now()
      WHERE "recent_view"."viewed_at" < now() - make_interval(mins => ${RECENT_REWRITE_MINUTES})`
    if (written > 0) {
      await this.prisma.$executeRaw`
        DELETE FROM "recent_view" r WHERE r."user_id" = ${userId}::uuid AND NOT EXISTS (
          SELECT 1 FROM (
            SELECT "kind", "target_id" FROM "recent_view" WHERE "user_id" = ${userId}::uuid
            ORDER BY "viewed_at" DESC, "target_id" LIMIT ${RECENTS_KEPT}) kept
          WHERE kept."kind" = r."kind" AND kept."target_id" = r."target_id")`
    }
  }

  /** Les consultations lisibles, de la plus récente à la plus ancienne, `limit` au plus. */
  async list(
    userId: string,
    projectIds: readonly string[],
    scope: ReadableScope,
    limit: number,
  ): Promise<HomeRecent[]> {
    const [issues, pages] = await Promise.all([
      this.prisma.$queryRaw<IssueRow[]>`
        SELECT i."id", i."number", i."title", r."viewed_at", p."id" AS project_id, p."key" AS project_key,
          p."name" AS project_name, s."id" AS status_id, s."name" AS status_name, s."category" AS status_category
        FROM "recent_view" r JOIN "issue" i ON i."id" = r."target_id"
          JOIN "project" p ON p."id" = i."project_id" JOIN "issue_status" s ON s."id" = i."status_id"
        WHERE r."user_id" = ${userId}::uuid AND r."kind" = 'issue' AND i."project_id" = ANY(${[...projectIds]}::uuid[])
        ORDER BY r."viewed_at" DESC, i."id" LIMIT ${limit}`,
      this.prisma.$queryRaw<PageRow[]>`
        SELECT pg."id", pg."title", r."viewed_at", sp."id" AS space_id, sp."key" AS space_key
        FROM "recent_view" r JOIN "page" pg ON pg."id" = r."target_id" JOIN "space" sp ON sp."id" = pg."space_id"
        WHERE r."user_id" = ${userId}::uuid AND r."kind" = 'page' AND ${readablePage('pg', scope, userId)}
        ORDER BY r."viewed_at" DESC, pg."id" LIMIT ${limit}`,
    ])
    const merged: HomeRecent[] = [
      ...issues.map((row): HomeRecent => ({
        kind: 'issue',
        viewedAt: row.viewed_at.toISOString(),
        id: row.id,
        key: `${row.project_key}-${row.number}`,
        number: row.number,
        title: row.title,
        projectId: row.project_id,
        projectKey: row.project_key,
        projectName: row.project_name,
        status: { id: row.status_id, name: row.status_name, category: row.status_category },
      })),
      ...pages.map((row): HomeRecent => ({
        kind: 'page',
        viewedAt: row.viewed_at.toISOString(),
        id: row.id,
        title: row.title,
        spaceId: row.space_id,
        spaceKey: row.space_key,
      })),
    ]

    return merged.sort((a, b) => b.viewedAt.localeCompare(a.viewedAt)).slice(0, limit)
  }
}
