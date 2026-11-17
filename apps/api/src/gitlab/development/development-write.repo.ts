// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { PrismaService } from '../../database/prisma.service.js'

export type BranchWrite = {
  name: string
  issueNumbers: number[]
  webUrl: string | null
  /** Total de commits du dernier envoi ; `null` quand l'événement n'en porte pas. */
  total: number | null
  at: Date
}

export type CommitWrite = {
  sha: string
  title: string
  authorName: string
  committedAt: Date
  url: string | null
  branch: string | null
  issueNumbers: number[]
}

export type MergeRequestWrite = {
  iid: number
  title: string
  state: string
  sourceBranch: string
  targetBranch: string
  url: string | null
  issueNumbers: number[]
  mergedAt: Date | null
  updatedAt: Date
}

export type PipelineWrite = {
  pipelineId: number
  ref: string
  sha: string
  status: string
  tag: boolean
  mergeRequestIid: number | null
  url: string | null
  at: Date
}

export type ReleaseWrite = {
  tagName: string
  name: string
  url: string | null
  releasedAt: Date | null
  issueNumbers: number[]
  deleted: boolean
  at: Date
}

/**
 * Écritures des données de développement, par clé naturelle. Chaque écriture porte l'instant de l'état qu'elle décrit :
 * un événement plus ancien que celui déjà enregistré ne change rien.
 */
@Injectable()
export class DevelopmentWriteRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Crée ou met à jour la branche ; ses numéros s'ajoutent à ceux déjà connus. Faux quand l'événement est périmé. */
  async upsertBranch(linkId: string, input: BranchWrite): Promise<boolean> {
    const existing = await this.prisma.gitlabBranch.findUnique({
      where: { linkId_name: { linkId, name: input.name } },
    })
    if (existing !== null && existing.stateAt > input.at) {
      return false
    }
    const issueNumbers = [
      ...new Set([...(existing?.issueNumbers ?? []), ...input.issueNumbers]),
    ].sort((a, b) => a - b)
    const data = {
      issueNumbers,
      deleted: false,
      lastPushTotal: input.total ?? existing?.lastPushTotal ?? null,
      webUrl: input.webUrl ?? existing?.webUrl ?? null,
      stateAt: input.at,
    }
    await this.prisma.gitlabBranch.upsert({
      where: { linkId_name: { linkId, name: input.name } },
      create: { linkId, name: input.name, ...data },
      update: data,
    })

    return true
  }

  async markBranchDeleted(linkId: string, name: string, at: Date): Promise<void> {
    await this.prisma.gitlabBranch.updateMany({
      where: { linkId, name, stateAt: { lte: at } },
      data: { deleted: true, stateAt: at },
    })
  }

  /** Les commits sont immuables : un commit déjà connu reste tel quel. */
  async insertCommits(linkId: string, commits: readonly CommitWrite[]): Promise<void> {
    if (commits.length > 0) {
      await this.prisma.gitlabCommit.createMany({
        data: commits.map((commit) => ({ linkId, ...commit })),
        skipDuplicates: true,
      })
    }
  }

  /** Crée ou met à jour la demande de fusion ; vrai quand l'état écrit est le plus récent connu. */
  async upsertMergeRequest(linkId: string, input: MergeRequestWrite): Promise<boolean> {
    const { updatedAt, ...fields } = input
    await this.prisma.gitlabMergeRequest.createMany({
      data: [{ linkId, ...fields, remoteUpdatedAt: updatedAt }],
      skipDuplicates: true,
    })
    const result = await this.prisma.gitlabMergeRequest.updateMany({
      where: { linkId, iid: input.iid, remoteUpdatedAt: { lte: updatedAt } },
      data: { ...fields, remoteUpdatedAt: updatedAt },
    })

    return result.count > 0
  }

  async upsertPipeline(linkId: string, input: PipelineWrite): Promise<boolean> {
    const { pipelineId, at, ...fields } = input
    await this.prisma.gitlabPipeline.createMany({
      data: [{ linkId, pipelineId: BigInt(pipelineId), ...fields, stateAt: at }],
      skipDuplicates: true,
    })
    const result = await this.prisma.gitlabPipeline.updateMany({
      where: { linkId, pipelineId: BigInt(pipelineId), stateAt: { lte: at } },
      data: { ...fields, stateAt: at },
    })

    return result.count > 0
  }

  async upsertRelease(linkId: string, input: ReleaseWrite): Promise<boolean> {
    const { at, ...fields } = input
    await this.prisma.gitlabRelease.createMany({
      data: [{ linkId, ...fields, stateAt: at }],
      skipDuplicates: true,
    })
    const result = await this.prisma.gitlabRelease.updateMany({
      where: { linkId, tagName: input.tagName, stateAt: { lte: at } },
      data: { ...fields, stateAt: at },
    })

    return result.count > 0
  }
}
