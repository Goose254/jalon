// -- Imports bibliothèques --
import type { PageKind } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { ANGLE_CLOSE, ANGLE_OPEN, MARK_START, MARK_STOP } from './excerpt.js'
import type { PageSearchRow } from './search.types.js'
import { PrismaService } from '../database/prisma.service.js'
import { knownIcon, knownIconColor } from '../pages/page-read.repo.js'
import { readablePage } from '../pages/page-sql.repo.js'
import type { ReadableScope } from '../pages/page-sql.repo.js'

/** Longueur du texte du corps que l'extrait parcourt. */
const HEADLINE_SOURCE_MAX = 30_000

type RawRow = {
  id: string
  title: string
  space_id: string
  space_key: string
  page_kind: PageKind
  icon: string | null
  icon_color: string | null
  title_marked: string
  body_marked: string
  rank: number
}

/** Recherche en texte intégral dans les pages ; tout est paramétré, le texte de l'utilisateur ne forme jamais du SQL. */
@Injectable()
export class SearchPageRepo {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Les pages dont le titre, le texte ou un commentaire correspond à `term`, de la plus à la moins pertinente. La
   * lisibilité (espace, archivage, restrictions de lecture de la page et de ses ancêtres) est jugée ici, dans la
   * requête, avant le classement et avant tout extrait : une page cachée n'apparaît pas et ne laisse aucun passage.
   */
  async search(
    scope: ReadableScope,
    userId: string,
    term: string,
    limit: number,
  ): Promise<PageSearchRow[]> {
    if (scope.projectIds.length === 0 && scope.spaceIds.length === 0) {
      return []
    }
    const reserved = MARK_START + MARK_STOP + ANGLE_OPEN + ANGLE_CLOSE
    const angles = ANGLE_OPEN + ANGLE_CLOSE
    const options = `StartSel=${MARK_START}, StopSel=${MARK_STOP}, MaxWords=30, MinWords=12, ShortWord=2`
    const rows = await this.prisma.$queryRaw<RawRow[]>`
      WITH q AS (SELECT websearch_to_tsquery('jalon_french', ${term}) AS query),
      top AS (
        SELECT s."page_id", s."title", s."body", s."comments", q.query,
               ts_rank_cd(s."tsv", q.query, 1) AS rank
        FROM "page_search" s JOIN "page" p ON p."id" = s."page_id", q
        WHERE s."tsv" @@ q.query AND ${readablePage('p', scope, userId)}
        ORDER BY rank DESC, s."page_id" DESC
        LIMIT ${limit}
      )
      SELECT p."id", p."title", sp."id" AS space_id, sp."key" AS space_key, top.rank,
             p."kind" AS page_kind, p."icon", p."icon_color",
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
                     concat_ws(E'\n', nullif(top."body", ''), nullif(top."comments", '')),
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
      JOIN "page" p ON p."id" = top."page_id"
      JOIN "space" sp ON sp."id" = p."space_id"
      ORDER BY top.rank DESC, top."page_id" DESC`

    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      pageKind: row.page_kind,
      icon: knownIcon(row.icon),
      iconColor: knownIconColor(row.icon_color),
      spaceId: row.space_id,
      spaceKey: row.space_key,
      titleMarked: row.title_marked,
      bodyMarked: row.body_marked,
      rank: row.rank,
    }))
  }
}
