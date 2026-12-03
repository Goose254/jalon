// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { PrismaService } from '../database/prisma.service.js'

/** Où se trouve aujourd'hui un ticket dont l'ancienne clé a été reprise par un déplacement. */
export type MovedIssue = { id: string; projectId: string; number: number }

/** Anciennes clés des tickets déplacés dans un autre projet : elles continuent de désigner le ticket. */
@Injectable()
export class IssueRedirectRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Le ticket qui avait le numéro `number` dans le projet `projectId`, ou `null` quand aucun n'en est parti. */
  async find(projectId: string, number: number): Promise<MovedIssue | null> {
    const row = await this.prisma.issueRedirect.findUnique({
      where: { oldProjectId_oldNumber: { oldProjectId: projectId, oldNumber: number } },
      select: { issue: { select: { id: true, projectId: true, number: true } } },
    })

    return row?.issue ?? null
  }
}
