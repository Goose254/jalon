// -- Imports bibliothèques --
import { toPlainText } from '@jalon/editor'
import type { ActivityKind } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type {
  ActivityCursor,
  ActivityEvent,
  ActivityFilters,
  ActivityScope,
} from './activity.types.js'
import { Prisma } from '../database/generated/client.js'
import { PrismaService } from '../database/prisma.service.js'
import { USER_REF_SELECT, toUserRef } from '../identity/user-ref.js'
import type { UserRef } from '../identity/user-ref.js'
import { readablePage } from '../pages/page-sql.repo.js'

/** Longueur maximale de l'extrait d'un commentaire. */
export const EXCERPT_MAX = 140

type Row = {
  key: string
  kind: ActivityKind
  at: Date
  actor_id: string | null
  actor_name: string | null
  project_id: string
  project_key: string
  project_name: string
  issue_number: number | null
  issue_title: string | null
  page_id: string | null
  page_title: string | null
  space_key: string | null
  before: unknown
  after: unknown
  name: string | null
  body: unknown
}

const nameOf = (value: unknown): string | null =>
  typeof value === 'object' && value !== null && 'name' in value && typeof value.name === 'string'
    ? value.name
    : null

const excerptOf = (body: unknown): string | null => {
  if (body === null || body === undefined) {
    return null
  }
  try {
    const text = toPlainText(body as Parameters<typeof toPlainText>[0])
      .replace(/\s+/g, ' ')
      .trim()

    return text.length > EXCERPT_MAX ? `${text.slice(0, EXCERPT_MAX - 3)}...` : text
  } catch {
    return null
  }
}

/** Condition qui ne garde que les lignes qui suivent le curseur dans l'ordre (instant, clé) décroissant. */
const after = (at: Prisma.Sql, key: Prisma.Sql, cursor: ActivityCursor | undefined): Prisma.Sql =>
  cursor === undefined
    ? Prisma.sql`true`
    : Prisma.sql`(${at} < ${cursor.at} OR (${at} = ${cursor.at} AND ${key} COLLATE "C" < ${cursor.key}::text COLLATE "C"))`

const wants = (filters: ActivityFilters, ...kinds: ActivityKind[]): boolean =>
  filters.kinds === undefined || kinds.some((kind) => filters.kinds?.includes(kind))

/**
 * Les sources du flux d'activité : chacune est une requête bornée par `limit`, filtrée par les projets lisibles au moment
 * de la lecture et jamais copiée. Un ticket est rattaché au projet où il se trouve aujourd'hui. Une page n'apparaît que
 * si la personne la lit (espace du projet, page non archivée, restrictions de lecture qui la listent).
 */
@Injectable()
export class ActivityRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Les événements de toutes les sources, du plus récent au plus ancien, `limit` au plus. */
  async read(
    scope: ActivityScope,
    filters: ActivityFilters,
    cursor: ActivityCursor | undefined,
    limit: number,
  ): Promise<ActivityEvent[]> {
    if (scope.projectIds.length === 0) {
      return []
    }
    const batches = await Promise.all([
      this.issueChanges(scope, filters, cursor, limit),
      this.comments(scope, filters, cursor, limit),
      this.versions(scope, filters, cursor, limit),
      this.sprints(scope, filters, cursor, limit),
      this.pages(scope, filters, cursor, limit),
    ])

    const rows = batches
      .flat()
      .sort(
        (a, b) => b.at.getTime() - a.at.getTime() || (a.key < b.key ? 1 : a.key > b.key ? -1 : 0),
      )
      .slice(0, limit)
    const actors = await this.actorsOf(rows)

    return rows.map((row) => toEvent(row, actors.get(row.actor_id ?? '')))
  }

  /** Les comptes auteurs des lignes retenues, lus en une requête : le flux ne porte que ceux qu'il montre. */
  private async actorsOf(rows: readonly Row[]): Promise<Map<string, UserRef>> {
    const ids = [...new Set(rows.flatMap((row) => (row.actor_id === null ? [] : [row.actor_id])))]
    if (ids.length === 0) {
      return new Map()
    }
    const users = await this.prisma.user.findMany({
      where: { id: { in: ids } },
      select: USER_REF_SELECT,
    })

    return new Map(users.map((user) => [user.id, toUserRef(user)]))
  }

  private async issueChanges(
    scope: ActivityScope,
    filters: ActivityFilters,
    cursor: ActivityCursor | undefined,
    limit: number,
  ): Promise<Row[]> {
    const fields = [
      ...(wants(filters, 'issue_created') ? ['created'] : []),
      ...(wants(filters, 'status_changed') ? ['status'] : []),
      ...(wants(filters, 'assigned') ? ['assignee'] : []),
    ]
    if (fields.length === 0) {
      return []
    }

    return this.prisma.$queryRaw<Row[]>`
      SELECT 'ic:' || c."id"::text AS key,
        CASE c."field" WHEN 'created' THEN 'issue_created' WHEN 'status' THEN 'status_changed' ELSE 'assigned' END AS kind,
        c."created_at" AS at, c."actor_id", u."display_name" AS actor_name,
        p."id" AS project_id, p."key" AS project_key, p."name" AS project_name,
        i."number" AS issue_number, i."title" AS issue_title,
        NULL::uuid AS page_id, NULL::text AS page_title, NULL::text AS space_key,
        c."before", c."after", NULL::text AS name, NULL::jsonb AS body
      FROM "issue_change" c
        JOIN "issue" i ON i."id" = c."issue_id"
        JOIN "project" p ON p."id" = i."project_id"
        LEFT JOIN "user" u ON u."id" = c."actor_id"
      WHERE i."project_id" = ANY(${[...scope.projectIds]}::uuid[]) AND c."field" = ANY(${fields}::text[])
        AND ${filters.actorId === undefined ? Prisma.sql`true` : Prisma.sql`c."actor_id" = ${filters.actorId}::uuid`}
        AND ${after(Prisma.sql`c."created_at"`, Prisma.sql`'ic:' || c."id"::text`, cursor)}
      ORDER BY c."created_at" DESC, 'ic:' || c."id"::text COLLATE "C" DESC
      LIMIT ${limit}`
  }

  private async comments(
    scope: ActivityScope,
    filters: ActivityFilters,
    cursor: ActivityCursor | undefined,
    limit: number,
  ): Promise<Row[]> {
    if (!wants(filters, 'comment_added')) {
      return []
    }

    return this.prisma.$queryRaw<Row[]>`
      SELECT 'cm:' || m."id"::text AS key, 'comment_added' AS kind, m."created_at" AS at,
        m."author_id" AS actor_id, u."display_name" AS actor_name,
        p."id" AS project_id, p."key" AS project_key, p."name" AS project_name,
        i."number" AS issue_number, i."title" AS issue_title,
        NULL::uuid AS page_id, NULL::text AS page_title, NULL::text AS space_key,
        NULL::jsonb AS before, NULL::jsonb AS after, NULL::text AS name, m."body"
      FROM "issue_comment" m
        JOIN "issue" i ON i."id" = m."issue_id"
        JOIN "project" p ON p."id" = i."project_id"
        LEFT JOIN "user" u ON u."id" = m."author_id"
      WHERE i."project_id" = ANY(${[...scope.projectIds]}::uuid[])
        AND ${filters.actorId === undefined ? Prisma.sql`true` : Prisma.sql`m."author_id" = ${filters.actorId}::uuid`}
        AND ${after(Prisma.sql`m."created_at"`, Prisma.sql`'cm:' || m."id"::text`, cursor)}
      ORDER BY m."created_at" DESC, 'cm:' || m."id"::text COLLATE "C" DESC
      LIMIT ${limit}`
  }

  /** Les versions livrées : sans auteur, elles n'apparaissent pas quand le flux est filtré par personne. */
  private async versions(
    scope: ActivityScope,
    filters: ActivityFilters,
    cursor: ActivityCursor | undefined,
    limit: number,
  ): Promise<Row[]> {
    if (!wants(filters, 'version_released') || filters.actorId !== undefined) {
      return []
    }

    return this.prisma.$queryRaw<Row[]>`
      SELECT 'vr:' || v."id"::text AS key, 'version_released' AS kind, v."released_at" AS at,
        NULL::uuid AS actor_id, NULL::text AS actor_name,
        p."id" AS project_id, p."key" AS project_key, p."name" AS project_name,
        NULL::int AS issue_number, NULL::text AS issue_title,
        NULL::uuid AS page_id, NULL::text AS page_title, NULL::text AS space_key,
        NULL::jsonb AS before, NULL::jsonb AS after, v."name", NULL::jsonb AS body
      FROM "version" v JOIN "project" p ON p."id" = v."project_id"
      WHERE v."project_id" = ANY(${[...scope.projectIds]}::uuid[]) AND v."released_at" IS NOT NULL
        AND ${after(Prisma.sql`v."released_at"`, Prisma.sql`'vr:' || v."id"::text`, cursor)}
      ORDER BY v."released_at" DESC, 'vr:' || v."id"::text COLLATE "C" DESC
      LIMIT ${limit}`
  }

  private async sprints(
    scope: ActivityScope,
    filters: ActivityFilters,
    cursor: ActivityCursor | undefined,
    limit: number,
  ): Promise<Row[]> {
    const kinds = [
      ...(wants(filters, 'sprint_started') ? ['started'] : []),
      ...(wants(filters, 'sprint_completed') ? ['completed'] : []),
    ]
    if (kinds.length === 0 || filters.actorId !== undefined) {
      return []
    }

    return this.prisma.$queryRaw<Row[]>`
      SELECT e.key, e.kind, e.at, NULL::uuid AS actor_id, NULL::text AS actor_name,
        p."id" AS project_id, p."key" AS project_key, p."name" AS project_name,
        NULL::int AS issue_number, NULL::text AS issue_title,
        NULL::uuid AS page_id, NULL::text AS page_title, NULL::text AS space_key,
        NULL::jsonb AS before, NULL::jsonb AS after, e.name, NULL::jsonb AS body
      FROM (
        SELECT 'ss:' || s."id"::text AS key, 'sprint_started' AS kind, s."started_at" AS at, s."name", s."project_id", 'started' AS phase
        FROM "sprint" s WHERE s."started_at" IS NOT NULL
        UNION ALL
        SELECT 'sc:' || s."id"::text, 'sprint_completed', s."completed_at", s."name", s."project_id", 'completed'
        FROM "sprint" s WHERE s."completed_at" IS NOT NULL
      ) e JOIN "project" p ON p."id" = e."project_id"
      WHERE e."project_id" = ANY(${[...scope.projectIds]}::uuid[]) AND e.phase = ANY(${kinds}::text[])
        AND ${after(Prisma.sql`e.at`, Prisma.sql`e.key`, cursor)}
      ORDER BY e.at DESC, e.key COLLATE "C" DESC
      LIMIT ${limit}`
  }

  private async pages(
    scope: ActivityScope,
    filters: ActivityFilters,
    cursor: ActivityCursor | undefined,
    limit: number,
  ): Promise<Row[]> {
    const phases = [
      ...(wants(filters, 'page_created') ? ['created'] : []),
      ...(wants(filters, 'page_updated') ? ['updated'] : []),
    ]
    if (phases.length === 0 || scope.pageProjectIds.length === 0) {
      return []
    }
    const readable = readablePage(
      'pg',
      { projectIds: scope.pageProjectIds, spaceIds: [] },
      scope.userId,
    )

    return this.prisma.$queryRaw<Row[]>`
      SELECT e.key, e.kind, e.at, e.actor_id, u."display_name" AS actor_name,
        p."id" AS project_id, p."key" AS project_key, p."name" AS project_name,
        NULL::int AS issue_number, NULL::text AS issue_title,
        pg."id" AS page_id, pg."title" AS page_title, sp."key" AS space_key,
        NULL::jsonb AS before, NULL::jsonb AS after, NULL::text AS name, NULL::jsonb AS body
      FROM (
        SELECT 'pc:' || g."id"::text AS key, 'page_created' AS kind, g."created_at" AS at, g."author_id" AS actor_id, g."id" AS page_id, 'created' AS phase
        FROM "page" g JOIN "space" s0 ON s0."id" = g."space_id"
        WHERE s0."project_id" = ANY(${[...scope.pageProjectIds]}::uuid[])
        UNION ALL
        SELECT 'pu:' || g."id"::text, 'page_updated', g."updated_at", g."last_editor_id", g."id", 'updated'
        FROM "page" g JOIN "space" s0 ON s0."id" = g."space_id"
        WHERE s0."project_id" = ANY(${[...scope.pageProjectIds]}::uuid[])
          AND g."updated_at" > g."created_at" + interval '1 minute'
      ) e
        JOIN "page" pg ON pg."id" = e.page_id
        JOIN "space" sp ON sp."id" = pg."space_id"
        JOIN "project" p ON p."id" = sp."project_id"
        LEFT JOIN "user" u ON u."id" = e.actor_id
      WHERE ${readable} AND e.phase = ANY(${phases}::text[]) AND pg."kind" = 'page'
        AND ${filters.actorId === undefined ? Prisma.sql`true` : Prisma.sql`e.actor_id = ${filters.actorId}::uuid`}
        AND ${after(Prisma.sql`e.at`, Prisma.sql`e.key`, cursor)}
      ORDER BY e.at DESC, e.key COLLATE "C" DESC
      LIMIT ${limit}`
  }
}

const toEvent = (row: Row, actor: UserRef | undefined): ActivityEvent => ({
  id: row.key,
  kind: row.kind,
  at: row.at.toISOString(),
  actor:
    row.actor_id === null
      ? null
      : {
          id: row.actor_id,
          displayName: row.actor_name ?? '',
          avatar: actor?.avatar ?? { kind: 'initials' },
        },
  project: { id: row.project_id, key: row.project_key, name: row.project_name },
  issue:
    row.issue_number === null
      ? null
      : {
          key: `${row.project_key}-${row.issue_number}`,
          number: row.issue_number,
          title: row.issue_title ?? '',
        },
  page:
    row.page_id === null
      ? null
      : { id: row.page_id, title: row.page_title ?? '', spaceKey: row.space_key ?? '' },
  detail: {
    from: row.kind === 'status_changed' ? nameOf(row.before) : null,
    to: row.kind === 'status_changed' || row.kind === 'assigned' ? nameOf(row.after) : null,
    name: row.name,
    excerpt: row.kind === 'comment_added' ? excerptOf(row.body) : null,
  },
})
