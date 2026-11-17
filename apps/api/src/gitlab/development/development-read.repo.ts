// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type {
  GitlabBranch,
  GitlabCommit,
  GitlabMergeRequest,
  GitlabPipeline,
  GitlabRelease,
} from '../../database/generated/client.js'
import { PrismaService } from '../../database/prisma.service.js'

export const COMMITS_SERVED = 50

/** Lectures des données de développement d'un ticket, bornées aux liens du projet. */
@Injectable()
export class DevelopmentReadRepo {
  constructor(private readonly prisma: PrismaService) {}

  branches(linkIds: readonly string[], number: number): Promise<GitlabBranch[]> {
    return this.prisma.gitlabBranch.findMany({
      where: { linkId: { in: [...linkIds] }, issueNumbers: { has: number } },
      orderBy: [{ stateAt: 'desc' }, { id: 'desc' }],
    })
  }

  async commits(
    linkIds: readonly string[],
    number: number,
  ): Promise<{ rows: GitlabCommit[]; total: number }> {
    const where = { linkId: { in: [...linkIds] }, issueNumbers: { has: number } }
    const [rows, total] = await Promise.all([
      this.prisma.gitlabCommit.findMany({
        where,
        orderBy: [{ committedAt: 'desc' }, { id: 'desc' }],
        take: COMMITS_SERVED,
      }),
      this.prisma.gitlabCommit.count({ where }),
    ])

    return { rows, total }
  }

  mergeRequests(linkIds: readonly string[], number: number): Promise<GitlabMergeRequest[]> {
    return this.prisma.gitlabMergeRequest.findMany({
      where: { linkId: { in: [...linkIds] }, issueNumbers: { has: number } },
      orderBy: [{ remoteUpdatedAt: 'desc' }, { id: 'desc' }],
    })
  }

  /** Les pipelines des branches et des demandes de fusion données, du plus récent au plus ancien. */
  pipelines(
    linkIds: readonly string[],
    refs: readonly string[],
    iids: readonly number[],
  ): Promise<GitlabPipeline[]> {
    if (refs.length === 0 && iids.length === 0) {
      return Promise.resolve([])
    }

    return this.prisma.gitlabPipeline.findMany({
      where: {
        linkId: { in: [...linkIds] },
        OR: [{ ref: { in: [...refs] } }, { mergeRequestIid: { in: [...iids] } }],
      },
      orderBy: [{ stateAt: 'desc' }, { id: 'desc' }],
      take: 500,
    })
  }

  /** Les publications qui citent le ticket, ou dont l'étiquette ou le nom est celui d'une version du ticket. */
  releases(
    linkIds: readonly string[],
    number: number,
    versionNames: readonly string[],
  ): Promise<GitlabRelease[]> {
    return this.prisma.gitlabRelease.findMany({
      where: {
        linkId: { in: [...linkIds] },
        deleted: false,
        OR: [
          { issueNumbers: { has: number } },
          { tagName: { in: [...versionNames] } },
          { name: { in: [...versionNames] } },
        ],
      },
      orderBy: [{ stateAt: 'desc' }, { id: 'desc' }],
    })
  }
}
