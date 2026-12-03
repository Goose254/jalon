// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { PrismaService } from '../database/prisma.service.js'

/** Une visite finit après ce délai sans ouverture de l'accueil, en minutes. */
export const VISIT_GAP_MINUTES = 30

/** Les visites de l'accueil : une ligne par personne, qui garde la visite en cours et la précédente. */
@Injectable()
export class HomeVisitRepo {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Note une ouverture de l'accueil et rend la dernière ouverture d'avant la visite en cours, ou `null` à la première
   * visite. Une ouverture à moins de `VISIT_GAP_MINUTES` de la précédente prolonge la même visite.
   */
  async touch(userId: string): Promise<Date | null> {
    const rows = await this.prisma.$queryRaw<{ last_visit_at: Date | null }[]>`
      INSERT INTO "home_visit" ("user_id", "last_visit_at", "current_visit_at")
      VALUES (${userId}::uuid, NULL, now())
      ON CONFLICT ("user_id") DO UPDATE SET
        "last_visit_at" = CASE
          WHEN "home_visit"."current_visit_at" < now() - make_interval(mins => ${VISIT_GAP_MINUTES})
          THEN "home_visit"."current_visit_at" ELSE "home_visit"."last_visit_at" END,
        "current_visit_at" = now()
      RETURNING "last_visit_at"`

    return rows[0]?.last_visit_at ?? null
  }
}
