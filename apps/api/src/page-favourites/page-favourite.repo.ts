// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { PrismaService } from '../database/prisma.service.js'
import { readablePage } from '../pages/page-sql.repo.js'
import type { ReadableScope } from '../pages/page-sql.repo.js'
import { toPageLink } from '../references/reference.repo.js'
import type { PageRow } from '../references/reference.repo.js'
import type { PageLink } from '../references/reference.types.js'

/** Au plus ce nombre de favoris servis. */
export const FAVOURITES_LIMIT = 100

/** Les favoris d'une personne. La lisibilité se juge à la lecture : une page devenue cachée disparaît de la liste. */
@Injectable()
export class PageFavouriteRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Les favoris lisibles, du plus récent au plus ancien. */
  async list(userId: string, scope: ReadableScope): Promise<PageLink[]> {
    const rows = await this.prisma.$queryRaw<PageRow[]>`
      SELECT p."id", p."title", p."kind" AS "pageKind", p."icon", p."icon_color" AS "iconColor",
        s."id" AS "spaceId", s."key" AS "spaceKey"
      FROM "page_favourite" f JOIN "page" p ON p."id" = f."page_id" JOIN "space" s ON s."id" = p."space_id"
      WHERE f."user_id" = ${userId}::uuid AND ${readablePage('p', scope, userId)}
      ORDER BY f."created_at" DESC, p."id" LIMIT ${FAVOURITES_LIMIT}`

    return rows.map(toPageLink)
  }

  async add(userId: string, pageId: string): Promise<void> {
    await this.prisma.pageFavourite.upsert({
      where: { userId_pageId: { userId, pageId } },
      create: { userId, pageId },
      update: {},
    })
  }

  async remove(userId: string, pageId: string): Promise<void> {
    await this.prisma.pageFavourite.deleteMany({ where: { userId, pageId } })
  }
}
