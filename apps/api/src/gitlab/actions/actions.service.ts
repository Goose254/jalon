// -- Imports bibliothèques --
import { proposeBranchName, isValidBranchName } from '@jalon/shared'
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common'

// -- Imports internes --
import type {
  CreateBranchBody,
  CreateMergeRequestBody,
  CreatedBranch,
  CreatedMergeRequest,
} from './action.schemas.js'
import { ActionsRepo } from './actions.repo.js'
import { AuditService } from '../../audit/audit.service.js'
import { AuthzService } from '../../authz/authz.service.js'
import type { AuthzCaller } from '../../authz/authz.service.js'
import { conflict } from '../../authz/conflict.js'
import { APP_CONFIG } from '../../config/config.module.js'
import type { Env } from '../../config/env.js'
import { mayEdit } from '../../issues/issue-access.js'
import { IssueRepo } from '../../issues/issue.repo.js'
import type { IssueView } from '../../issues/issue.types.js'
import { onOrigin } from '../client/origin.js'
import { GitlabClients } from '../connections/gitlab-clients.service.js'
import { DevelopmentWriteRepo } from '../development/development-write.repo.js'
import { rethrowGitlab } from '../gitlab-refusal.js'
import { LinkRepo } from '../links/link.repo.js'
import type { LinkRecord } from '../links/link.types.js'

const TITLE_MAX = 255

/**
 * Actions sortantes depuis un ticket : créer la branche, créer la demande de fusion. Elles passent par le robot de la
 * connexion et disent dans GitLab qui les a demandées (son nom affiché seulement) et pour quel ticket. Les erreurs de
 * GitLab deviennent un 409 ou un 502 avec un code, jamais son message.
 */
@Injectable()
export class ActionsService {
  constructor(
    private readonly issues: IssueRepo,
    private readonly links: LinkRepo,
    private readonly clients: GitlabClients,
    private readonly writes: DevelopmentWriteRepo,
    private readonly authz: AuthzService,
    private readonly repo: ActionsRepo,
    private readonly audit: AuditService,
    @Inject(APP_CONFIG) private readonly config: Env,
  ) {}

  async createBranch(
    caller: AuthzCaller,
    projectId: string,
    number: number,
    body: CreateBranchBody,
  ): Promise<{ branch: CreatedBranch }> {
    const { issue, link } = await this.prepare(caller, projectId, number, body.linkId)
    const name = body.name ?? proposeBranchName(issue.key, issue.title)
    if (!isValidBranchName(name)) {
      throw new BadRequestException('Requête invalide.')
    }
    const client = this.clients.forConnection(link.connection)
    try {
      const ref =
        body.ref ??
        link.defaultBranch ??
        (await client.project(link.gitlabProjectId)).default_branch
      if (ref === null || ref === undefined) {
        throw conflict('ref_not_found')
      }
      const created = await client.createBranch(link.gitlabProjectId, name, ref)
      const webUrl = onOrigin(created.web_url, client.origin)
      await this.writes.upsertBranch(link.id, {
        name: created.name,
        issueNumbers: [issue.number],
        webUrl,
        total: null,
        at: new Date(),
      })
      await this.audit.record({
        actorId: caller.userId,
        action: 'gitlab.branch_created',
        targetType: 'gitlab_link',
        targetId: link.id,
        data: { issue: issue.key, branch: created.name },
      })

      return { branch: { linkId: link.id, repository: link.path, name: created.name, webUrl } }
    } catch (error) {
      return rethrowGitlab(error, {
        conflict: 'branch_exists',
        not_found: 'ref_not_found',
        rejected: 'ref_not_found',
      })
    }
  }

  async createMergeRequest(
    caller: AuthzCaller,
    projectId: string,
    number: number,
    body: CreateMergeRequestBody,
  ): Promise<{ mergeRequest: CreatedMergeRequest }> {
    const { issue, link } = await this.prepare(caller, projectId, number, body.linkId)
    const client = this.clients.forConnection(link.connection)
    try {
      await client.branch(link.gitlabProjectId, body.sourceBranch)
      const target =
        body.targetBranch ??
        link.defaultBranch ??
        (await client.project(link.gitlabProjectId)).default_branch
      if (target === null || target === undefined) {
        throw conflict('ref_not_found')
      }
      const created = await client.createMergeRequest(link.gitlabProjectId, {
        source: body.sourceBranch,
        target,
        title: (body.title ?? `${issue.key} ${issue.title}`).slice(0, TITLE_MAX),
        description: await this.describe(caller, projectId, issue),
      })
      const webUrl = onOrigin(created.web_url, client.origin)
      await this.writes.upsertMergeRequest(link.id, {
        iid: created.iid,
        title: created.title,
        state: created.state,
        sourceBranch: created.source_branch,
        targetBranch: created.target_branch,
        url: webUrl,
        issueNumbers: [issue.number],
        mergedAt: null,
        updatedAt: created.updated_at,
      })
      await this.audit.record({
        actorId: caller.userId,
        action: 'gitlab.merge_request_created',
        targetType: 'gitlab_link',
        targetId: link.id,
        data: { issue: issue.key, iid: created.iid },
      })

      return {
        mergeRequest: {
          linkId: link.id,
          repository: link.path,
          iid: created.iid,
          title: created.title,
          state: created.state,
          sourceBranch: created.source_branch,
          targetBranch: created.target_branch,
          webUrl,
        },
      }
    } catch (error) {
      return rethrowGitlab(error, {
        conflict: 'merge_request_exists',
        rejected: 'merge_request_rejected',
        not_found: 'branch_missing',
      })
    }
  }

  /** Ce que GitLab apprend : le ticket, son adresse dans l'application et le nom affiché de la personne qui demande. */
  private async describe(
    caller: AuthzCaller,
    projectId: string,
    issue: IssueView,
  ): Promise<string> {
    const name = await this.repo.displayName(caller.userId)
    const address = `${this.config.APP_ORIGIN}/projets/${projectId}/tickets/${issue.number}`

    return `Demandée depuis Jalon par ${name} pour le ticket ${issue.key}.\n\n${issue.key} : ${issue.title}\n${address}`
  }

  /** Le ticket, le lien visé, et le droit de l'appelant de modifier ce ticket. */
  private async prepare(
    caller: AuthzCaller,
    projectId: string,
    number: number,
    linkId: string | undefined,
  ): Promise<{ issue: IssueView; link: LinkRecord }> {
    const issue = await this.issues.findByNumber(projectId, number)
    if (issue === null) {
      throw new NotFoundException()
    }
    const keys = await this.authz.keysAt(caller, { projectId })
    if (!mayEdit(keys, caller.userId, issue)) {
      throw new ForbiddenException()
    }

    return { issue, link: await this.pickLink(projectId, linkId) }
  }

  private async pickLink(projectId: string, linkId: string | undefined): Promise<LinkRecord> {
    if (linkId !== undefined) {
      const link = await this.links.findInProject(projectId, linkId)
      if (link === null) {
        throw new NotFoundException()
      }
      if (!link.enabled) {
        throw conflict('link_disabled')
      }

      return link
    }
    const enabled = await this.links.enabledByProject(projectId)
    const [only] = enabled
    if (only === undefined) {
      throw conflict('no_link')
    }
    if (enabled.length > 1) {
      throw conflict('link_required')
    }

    return only
  }
}
