// -- Imports bibliothèques --
import type { TicketReference } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { ANGLE_CLOSE, ANGLE_OPEN, MARK_START, MARK_STOP } from './excerpt.js'
import type { SearchRow } from './search.types.js'
import { PrismaService } from '../database/prisma.service.js'

type RawRow = {
  id: string
  project_key: string
  number: number
  project_id: string
  title: string
  status_name: string
  status_category: SearchRow['statusCategory']
  title_marked: string
  body_marked: string
  archived: boolean
  rank: number
}

const toRow = (row: RawRow): SearchRow => ({
  id: row.id,
  projectKey: row.project_key,
  number: row.number,
  projectId: row.project_id,
  title: row.title,
  statusName: row.status_name,
  statusCategory: row.status_category,
  titleMarked: row.title_marked,
  bodyMarked: row.body_marked,
  archived: row.archived,
  rank: row.rank,
})

/** Longueur du texte du corps que l'extrait parcourt. */
const HEADLINE_SOURCE_MAX = 30_000

/** Recherche en texte intégral : tout est paramétré, le texte de l'utilisateur ne forme jamais un fragment de SQL. */
@Injectable()
export class SearchRepo {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Les tickets des projets `projectIds` dont le titre, la description ou un commentaire correspond à `term`, du plus
   * pertinent au moins pertinent (le titre pèse plus que la description, qui pèse plus que les commentaires).
   * `websearch_to_tsquery` accepte n'importe quelle saisie : guillemets, `-`, `or`.
   */
  async search(projectIds: readonly string[], term: string, limit: number): Promise<SearchRow[]> {
    if (projectIds.length === 0) {
      return []
    }
    // Les repères et les caractères de substitution présents dans le texte sont retirés avant le calcul des extraits.
    const reserved = MARK_START + MARK_STOP + ANGLE_OPEN + ANGLE_CLOSE
    const angles = ANGLE_OPEN + ANGLE_CLOSE
    const options = `StartSel=${MARK_START}, StopSel=${MARK_STOP}, MaxWords=30, MinWords=12, ShortWord=2`
    const rows = await this.prisma.$queryRaw<RawRow[]>`
      WITH q AS (SELECT websearch_to_tsquery('jalon_french', ${term}) AS query),
      top AS (
        SELECT s."issue_id", s."title", s."description", s."comments", q.query,
               ts_rank_cd(s."tsv", q.query, 1) AS rank
        FROM "issue_search" s, q
        WHERE s."project_id" = ANY(${[...projectIds]}::uuid[]) AND s."tsv" @@ q.query
        ORDER BY rank DESC, s."issue_id" DESC
        LIMIT ${limit}
      )
      SELECT i."id", p."key" AS project_key, i."number", i."project_id", i."title",
             st."name" AS status_name, st."category"::text AS status_category, top.rank,
             (i."archived_at" IS NOT NULL) AS archived,
             ts_headline(
               'jalon_french',
               translate(translate(top."title", ${reserved}, ''), '<>', ${angles}),
               top.query,
               ${options}
             ) AS title_marked,
             ts_headline(
               'jalon_french',
               translate(
                 translate(
                   left(
                     concat_ws(E'\n', nullif(top."description", ''), nullif(top."comments", '')),
                     ${HEADLINE_SOURCE_MAX}
                   ),
                   ${reserved},
                   ''
                 ),
                 '<>',
                 ${angles}
               ),
               top.query,
               ${options}
             ) AS body_marked
      FROM top
      JOIN "issue" i ON i."id" = top."issue_id"
      JOIN "project" p ON p."id" = i."project_id"
      JOIN "issue_status" st ON st."id" = i."status_id"
      ORDER BY top.rank DESC, top."issue_id" DESC`

    return rows.map(toRow)
  }

  /**
   * Les tickets des projets `projectIds` que `reference` désigne : le numéro, dans le projet de la clé quand elle est
   * donnée ou dans tous sinon, sous la clé actuelle du ticket ou sous celle qu'il portait avant un déplacement. Dans
   * l'ordre des clés de projet.
   */
  async byReference(
    projectIds: readonly string[],
    reference: TicketReference,
    limit: number,
  ): Promise<SearchRow[]> {
    if (projectIds.length === 0) {
      return []
    }
    const keyed = reference.projectKey
    const rows = await this.prisma.issue.findMany({
      where: {
        projectId: { in: [...projectIds] },
        OR: [
          { number: reference.number, ...(keyed === null ? {} : { project: { key: keyed } }) },
          {
            redirects: {
              some: {
                oldNumber: reference.number,
                ...(keyed === null ? {} : { oldProject: { key: keyed } }),
              },
            },
          },
        ],
      },
      select: {
        id: true,
        number: true,
        title: true,
        projectId: true,
        archivedAt: true,
        project: { select: { key: true } },
        status: { select: { name: true, category: true } },
      },
      orderBy: [{ project: { key: 'asc' } }, { number: 'asc' }],
      take: limit,
    })

    return rows.map((row) => ({
      id: row.id,
      projectKey: row.project.key,
      number: row.number,
      projectId: row.projectId,
      title: row.title,
      statusName: row.status.name,
      statusCategory: row.status.category,
      titleMarked: row.title,
      bodyMarked: '',
      archived: row.archivedAt !== null,
      rank: Number.POSITIVE_INFINITY,
    }))
  }
}
