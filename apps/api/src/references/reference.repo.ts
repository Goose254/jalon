// -- Imports bibliothèques --
import { formatIssueKey, parseIssueKey } from '@jalon/shared'
import type { PageKind } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { IssueLink, PageLink, ReferenceEnd } from './reference.types.js'
import { Prisma } from '../database/generated/client.js'
import { PrismaService } from '../database/prisma.service.js'
import { knownIcon, knownIconColor } from '../pages/page-read.repo.js'
import { readablePage } from '../pages/page-sql.repo.js'
import type { ReadableScope } from '../pages/page-sql.repo.js'

/** Au plus ce nombre de liens servis pour une page ou un ticket. */
export const LINKS_LIMIT = 200

type Side = 'source' | 'target'

const columns = (side: Side): { kind: Prisma.Sql; id: Prisma.Sql } => ({
  kind: Prisma.raw(`r."${side}_kind"`),
  id: Prisma.raw(`r."${side}_id"`),
})

/** Lectures des références : chaque liste applique elle-même ce que l'appelant lit, jamais le contenu d'une page cachée. */
@Injectable()
export class ReferenceRepo {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Les pages lisibles de l'autre côté des références dont `fixed` occupe le côté `fixedSide` : avec `source`, ce que
   * `fixed` cite ; avec `target`, ce qui le cite.
   */
  linkedPages(
    fixedSide: Side,
    fixed: ReferenceEnd,
    scope: ReadableScope,
    userId: string,
  ): Promise<PageLink[]> {
    const here = columns(fixedSide)
    const there = columns(fixedSide === 'source' ? 'target' : 'source')

    return this.prisma.$queryRaw<PageRow[]>`
      SELECT p."id", p."title", p."kind" AS "pageKind", p."icon", p."icon_color" AS "iconColor",
        s."id" AS "spaceId", s."key" AS "spaceKey"
      FROM "content_reference" r
      JOIN "page" p ON p."id" = ${there.id} JOIN "space" s ON s."id" = p."space_id"
      WHERE ${here.kind} = ${fixed.kind}::reference_kind AND ${here.id} = ${fixed.id}::uuid
        AND ${there.kind} = 'page'::reference_kind AND ${readablePage('p', scope, userId)}
      ORDER BY p."title", p."id" LIMIT ${LINKS_LIMIT}`.then((rows) => rows.map(toPageLink))
  }

  /** Les tickets des projets lisibles de l'autre côté des références dont `fixed` occupe le côté `fixedSide`. */
  async linkedIssues(
    fixedSide: Side,
    fixed: ReferenceEnd,
    projectIds: readonly string[],
  ): Promise<IssueLink[]> {
    const here = columns(fixedSide)
    const there = columns(fixedSide === 'source' ? 'target' : 'source')
    const rows = await this.prisma.$queryRaw<IssueRow[]>`
      SELECT i."id", i."title", i."number", i."project_id" AS "projectId", pr."key" AS "projectKey"
      FROM "content_reference" r
      JOIN "issue" i ON i."id" = ${there.id} JOIN "project" pr ON pr."id" = i."project_id"
      WHERE ${here.kind} = ${fixed.kind}::reference_kind AND ${here.id} = ${fixed.id}::uuid
        AND ${there.kind} = 'issue'::reference_kind AND i."project_id" = ANY(${[...projectIds]}::uuid[])
      ORDER BY pr."key", i."number" LIMIT ${LINKS_LIMIT}`

    return rows.map(toIssueLink)
  }

  /** Les pages lisibles parmi ces identifiants. */
  resolvePages(ids: readonly string[], scope: ReadableScope, userId: string): Promise<PageLink[]> {
    if (ids.length === 0) {
      return Promise.resolve([])
    }

    return this.prisma.$queryRaw<PageRow[]>`
      SELECT p."id", p."title", p."kind" AS "pageKind", p."icon", p."icon_color" AS "iconColor",
        s."id" AS "spaceId", s."key" AS "spaceKey"
      FROM "page" p JOIN "space" s ON s."id" = p."space_id"
      WHERE p."id" = ANY(${[...ids]}::uuid[]) AND ${readablePage('p', scope, userId)}`.then(
      (rows) => rows.map(toPageLink),
    )
  }

  /** Les tickets des projets lisibles parmi ces identifiants et ces clés. */
  async resolveIssues(
    ids: readonly string[],
    keys: readonly string[],
    projectIds: readonly string[],
  ): Promise<IssueLink[]> {
    const pairs = keys.flatMap((key) => {
      const parsed = parseIssueKey(key)

      return parsed === null ? [] : [Prisma.sql`(${parsed.projectKey}, ${parsed.number}::int)`]
    })
    if (ids.length === 0 && pairs.length === 0) {
      return []
    }
    // Une ancienne clé d'un ticket déplacé le désigne encore.
    const byKey =
      pairs.length === 0
        ? Prisma.sql`FALSE`
        : Prisma.sql`((pr."key", i."number") IN (${Prisma.join(pairs)})
            OR EXISTS (
              SELECT 1 FROM "issue_redirect" r JOIN "project" op ON op."id" = r."old_project_id"
              WHERE r."issue_id" = i."id" AND (op."key", r."old_number") IN (${Prisma.join(pairs)})))`
    const rows = await this.prisma.$queryRaw<IssueRow[]>`
      SELECT i."id", i."title", i."number", i."project_id" AS "projectId", pr."key" AS "projectKey"
      FROM "issue" i JOIN "project" pr ON pr."id" = i."project_id"
      WHERE i."project_id" = ANY(${[...projectIds]}::uuid[])
        AND (i."id" = ANY(${[...ids]}::uuid[]) OR ${byKey})`

    return rows.map(toIssueLink)
  }
}

export type PageRow = {
  id: string
  title: string
  pageKind: PageKind
  icon: string | null
  iconColor: string | null
  spaceId: string
  spaceKey: string
}

/** Une ligne de page en lien servi : l'icône ou la couleur hors catalogue se lit comme absente. */
export const toPageLink = (row: PageRow): PageLink => ({
  kind: 'page',
  id: row.id,
  title: row.title,
  pageKind: row.pageKind,
  icon: knownIcon(row.icon),
  iconColor: knownIconColor(row.iconColor),
  spaceId: row.spaceId,
  spaceKey: row.spaceKey,
})

type IssueRow = {
  id: string
  title: string
  number: number
  projectId: string
  projectKey: string
}

const toIssueLink = (row: IssueRow): IssueLink => ({
  kind: 'issue',
  id: row.id,
  key: formatIssueKey(row.projectKey, row.number),
  title: row.title,
  projectId: row.projectId,
  number: row.number,
})
