// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { PrismaService } from '../database/prisma.service.js'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Où vit un espace : un projet (sa base de connaissances) ou lui-même (espace autonome, `projectId` nul). */
export type SpaceContainer = { projectId: string | null }

/** Ce que l'évaluation lit d'une page : son espace et les pages dont les restrictions pèsent sur elle. */
export type PageAccess = {
  spaceId: string
  projectId: string | null
  viewRestrictors: string[]
  editRestrictors: string[]
}

/** Lectures minimales qui servent l'évaluation des droits sur les espaces et les pages. */
@Injectable()
export class SpaceAccessRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Le conteneur de l'espace, ou `null` quand il n'existe pas. */
  async containerOf(spaceId: string): Promise<SpaceContainer | null> {
    if (!UUID.test(spaceId)) {
      return null
    }
    const space = await this.prisma.space.findUnique({
      where: { id: spaceId },
      select: { projectId: true },
    })

    return space === null ? null : { projectId: space.projectId }
  }

  /** L'espace et les restrictions d'une page, ou `null` quand elle n'existe pas. */
  async pageAccess(pageId: string): Promise<PageAccess | null> {
    if (!UUID.test(pageId)) {
      return null
    }
    const page = await this.prisma.page.findUnique({
      where: { id: pageId },
      select: {
        spaceId: true,
        viewRestrictors: true,
        editRestrictors: true,
        space: { select: { projectId: true } },
      },
    })

    return page === null
      ? null
      : {
          spaceId: page.spaceId,
          projectId: page.space.projectId,
          viewRestrictors: page.viewRestrictors,
          editRestrictors: page.editRestrictors,
        }
  }

  /**
   * Parmi les pages données, celles dont la liste de ce genre porte le compte, directement ou par un groupe.
   * Une seule requête, sur l'index du principal.
   */
  async listedOn(
    userId: string,
    pageIds: readonly string[],
    kind: 'view' | 'edit',
  ): Promise<Set<string>> {
    const rows = await this.prisma.$queryRaw<{ page_id: string }[]>`
      SELECT r."page_id" FROM "page_restriction" r
      WHERE r."kind" = ${kind}::page_restriction_kind AND r."page_id" = ANY(${[...pageIds]}::uuid[])
        AND ((r."principal_type" = 'user' AND r."principal_id" = ${userId}::uuid)
          OR (r."principal_type" = 'group' AND r."principal_id" IN (
            SELECT m."group_id" FROM "group_member" m WHERE m."user_id" = ${userId}::uuid)))`

    return new Set(rows.map((row) => row.page_id))
  }
}
