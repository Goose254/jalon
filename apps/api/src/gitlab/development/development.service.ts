// -- Imports bibliothèques --
import { Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { DevelopmentReadRepo } from './development-read.repo.js'
import type { DevelopmentPipeline, DevelopmentView } from './development.types.js'
import { IssueRepo } from '../../issues/issue.repo.js'
import { onOrigin } from '../client/origin.js'
import { LinkRepo } from '../links/link.repo.js'
import { versionNameVariants } from '../release/version-names.js'

type PipelineRow = Awaited<ReturnType<DevelopmentReadRepo['pipelines']>>[number]

const pipelineOf = (row: PipelineRow | undefined, origin: string): DevelopmentPipeline | null =>
  row === undefined
    ? null
    : { status: row.status, webUrl: onOrigin(row.url, origin), at: row.stateAt }

/** Le panneau de développement d'un ticket : branches, commits, demandes de fusion, pipelines et publications. */
@Injectable()
export class DevelopmentService {
  constructor(
    private readonly issues: IssueRepo,
    private readonly links: LinkRepo,
    private readonly reads: DevelopmentReadRepo,
  ) {}

  async forIssue(projectId: string, number: number): Promise<DevelopmentView> {
    const issue = await this.issues.findByNumber(projectId, number)
    if (issue === null) {
      throw new NotFoundException()
    }
    const links = await this.links.listByProject(projectId)
    const byId = new Map(
      links.map((link) => [
        link.id,
        { path: link.path, origin: new URL(link.connection.baseUrl).origin },
      ]),
    )
    const view: DevelopmentView = {
      links: links.map((link) => ({
        id: link.id,
        repository: link.path,
        enabled: link.enabled,
        defaultBranch: link.defaultBranch,
      })),
      branches: [],
      commits: [],
      commitCount: 0,
      mergeRequests: [],
      releases: [],
    }
    if (links.length === 0) {
      return view
    }
    const linkIds = links.map((link) => link.id)
    const versions = issue.fixVersion === null ? [] : versionNameVariants(issue.fixVersion.name)
    const [branches, commits, mergeRequests, releases] = await Promise.all([
      this.reads.branches(linkIds, number),
      this.reads.commits(linkIds, number),
      this.reads.mergeRequests(linkIds, number),
      this.reads.releases(linkIds, number, versions),
    ])
    const pipelines = await this.reads.pipelines(
      linkIds,
      [...branches.map((branch) => branch.name), ...mergeRequests.map((mr) => mr.sourceBranch)],
      mergeRequests.map((mr) => mr.iid),
    )
    const info = (linkId: string): { path: string; origin: string } =>
      byId.get(linkId) ?? { path: '', origin: '' }
    const latest = (
      linkId: string,
      matches: (row: PipelineRow) => boolean,
    ): PipelineRow | undefined => pipelines.find((row) => row.linkId === linkId && matches(row))

    view.branches = branches.map((row) => ({
      linkId: row.linkId,
      repository: info(row.linkId).path,
      name: row.name,
      webUrl: onOrigin(row.webUrl, info(row.linkId).origin),
      deleted: row.deleted,
      lastPushCommits: row.lastPushTotal,
      pipeline: pipelineOf(
        latest(row.linkId, (p) => p.ref === row.name && !p.tag),
        info(row.linkId).origin,
      ),
    }))
    view.commits = commits.rows.map((row) => ({
      linkId: row.linkId,
      repository: info(row.linkId).path,
      sha: row.sha,
      title: row.title,
      authorName: row.authorName,
      committedAt: row.committedAt,
      webUrl: onOrigin(row.url, info(row.linkId).origin),
      branch: row.branch,
    }))
    view.commitCount = commits.total
    view.mergeRequests = mergeRequests.map((row) => ({
      linkId: row.linkId,
      repository: info(row.linkId).path,
      iid: row.iid,
      title: row.title,
      state: row.state,
      sourceBranch: row.sourceBranch,
      targetBranch: row.targetBranch,
      webUrl: onOrigin(row.url, info(row.linkId).origin),
      updatedAt: row.remoteUpdatedAt,
      pipeline: pipelineOf(
        latest(row.linkId, (p) => p.mergeRequestIid === row.iid) ??
          latest(row.linkId, (p) => p.ref === row.sourceBranch && !p.tag),
        info(row.linkId).origin,
      ),
    }))
    view.releases = releases.map((row) => ({
      linkId: row.linkId,
      repository: info(row.linkId).path,
      tag: row.tagName,
      name: row.name,
      webUrl: onOrigin(row.url, info(row.linkId).origin),
      releasedAt: row.releasedAt,
    }))

    return view
  }
}
