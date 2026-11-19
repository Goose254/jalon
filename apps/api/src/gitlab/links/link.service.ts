// -- Imports bibliothèques --
import { randomUUID } from 'node:crypto'

import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { LinkRepo } from './link.repo.js'
import type { CreateLinkBody, UpdateLinkBody } from './link.schemas.js'
import type { LinkHealthState, LinkPatch, LinkRecord, LinkView } from './link.types.js'
import { toLinkView } from './link.view.js'
import { AuditService } from '../../audit/audit.service.js'
import type { AuthzCaller } from '../../authz/authz.service.js'
import { conflict, conflictWith } from '../../authz/conflict.js'
import { APP_CONFIG } from '../../config/config.module.js'
import type { Env } from '../../config/env.js'
import { SecretBoxService } from '../../crypto/secret-box.service.js'
import { generateToken } from '../../crypto/token.js'
import { isLocalOnlyHost } from '../../outbound/address-policy.js'
import { GitlabRequestError } from '../client/gitlab-errors.js'
import { ConnectionRepo } from '../connections/connection.repo.js'
import { GitlabClients } from '../connections/gitlab-clients.service.js'
import { fromGitlab, fromHookCreation } from '../gitlab-refusal.js'

/** Adresse que GitLab appelle pour ce lien. */
export const hookUrlOf = (config: Pick<Env, 'APP_ORIGIN'>, linkId: string): string =>
  `${config.APP_ORIGIN}/hooks/gitlab/${linkId}`

/** Liens d'un projet avec des projets GitLab : le lien enregistre un webhook (sauf s'il en est dispensé), le délien le retire. */
@Injectable()
export class LinkService {
  private readonly logger = new Logger(LinkService.name)

  constructor(
    private readonly repo: LinkRepo,
    private readonly connections: ConnectionRepo,
    private readonly clients: GitlabClients,
    private readonly secrets: SecretBoxService,
    private readonly audit: AuditService,
    @Inject(APP_CONFIG) private readonly config: Env,
  ) {}

  async list(projectId: string): Promise<{ links: LinkView[] }> {
    return { links: (await this.repo.listByProject(projectId)).map(toLinkView) }
  }

  async create(caller: AuthzCaller, projectId: string, body: CreateLinkBody): Promise<LinkView> {
    const connection = await this.connections.find(body.connectionId)
    if (connection === null) {
      throw new NotFoundException()
    }
    const webhook = body.webhook ?? true
    if (webhook) {
      this.requireReachableOrigin()
    }
    const client = this.clients.forConnection(connection)
    let target
    try {
      target = await client.project(body.project.replace(/^\/+|\/+$/g, ''))
    } catch (error) {
      throw fromGitlab(error, {
        not_found: 'gitlab_project_not_found',
        forbidden: 'gitlab_project_not_found',
      })
    }
    if (await this.repo.exists(projectId, connection.id, target.id)) {
      throw conflict('gitlab_link_exists')
    }
    const id = randomUUID()
    const secret = webhook ? generateToken() : null
    const hookId = secret === null ? null : await this.registerHook(client, target.id, id, secret)
    const created = await this.repo
      .create({
        id,
        projectId,
        connectionId: connection.id,
        gitlabProjectId: target.id,
        path: target.path_with_namespace,
        name: target.name,
        webUrl: target.web_url,
        defaultBranch: target.default_branch ?? null,
        hookId,
        hookSecretSealed: secret === null ? null : this.secrets.seal(secret),
        syncReleasesIn: body.syncReleasesIn ?? false,
        syncReleasesOut: body.syncReleasesOut ?? false,
      })
      .catch(async (error: unknown) => {
        await this.discardHook(client, target.id, hookId)
        throw error
      })
    if (created === null) {
      await this.discardHook(client, target.id, hookId)
      throw conflict('gitlab_link_exists')
    }
    await this.audit.record({
      actorId: caller.userId,
      action: 'gitlab.link_created',
      targetType: 'gitlab_link',
      targetId: created.id,
      data: {
        projectId,
        gitlabProjectId: target.id,
        path: target.path_with_namespace,
        webhook,
      },
    })

    return toLinkView(created)
  }

  /** Enregistre le webhook d'un lien qui n'en a pas : mêmes refus qu'à la création d'un lien avec webhook. */
  async registerWebhook(caller: AuthzCaller, projectId: string, linkId: string): Promise<LinkView> {
    const link = await this.require(projectId, linkId)
    if (link.hookSecretSealed !== null) {
      throw conflict('webhook_exists')
    }
    this.requireReachableOrigin()
    const client = this.clients.forConnection(link.connection)
    const secret = generateToken()
    const hookId = await this.registerHook(client, link.gitlabProjectId, link.id, secret)
    const updated = await this.repo
      .update(link.id, { hookId, hookSecretSealed: this.secrets.seal(secret) })
      .catch(async (error: unknown) => {
        await this.discardHook(client, link.gitlabProjectId, hookId)
        throw error
      })
    if (updated === null) {
      await this.discardHook(client, link.gitlabProjectId, hookId)
      throw new NotFoundException()
    }
    await this.audit.record({
      actorId: caller.userId,
      action: 'gitlab.webhook_registered',
      targetType: 'gitlab_link',
      targetId: link.id,
      data: { projectId, gitlabProjectId: link.gitlabProjectId },
    })

    return toLinkView(updated)
  }

  async update(
    caller: AuthzCaller,
    projectId: string,
    linkId: string,
    body: UpdateLinkBody,
  ): Promise<LinkView> {
    await this.require(projectId, linkId)
    const updated = await this.repo.update(linkId, body)
    if (updated === null) {
      throw new NotFoundException()
    }
    await this.audit.record({
      actorId: caller.userId,
      action: 'gitlab.link_updated',
      targetType: 'gitlab_link',
      targetId: linkId,
      data: { projectId, ...body },
    })

    return toLinkView(updated)
  }

  /** Retire le lien et son webhook ; si GitLab ne répond pas, le lien part quand même et la réponse le dit. */
  async remove(
    caller: AuthzCaller,
    projectId: string,
    linkId: string,
  ): Promise<{ hookRemoved: boolean }> {
    const link = await this.require(projectId, linkId)
    const hookRemoved =
      link.hookId === null
        ? true
        : await this.removeHook(
            this.clients.forConnection(link.connection),
            link.gitlabProjectId,
            link.hookId,
          )
    if (!(await this.repo.delete(linkId))) {
      throw new NotFoundException()
    }
    await this.audit.record({
      actorId: caller.userId,
      action: 'gitlab.link_removed',
      targetType: 'gitlab_link',
      targetId: linkId,
      data: { projectId, gitlabProjectId: link.gitlabProjectId, hookRemoved },
    })

    return { hookRemoved }
  }

  /** L'état du lien côté GitLab : le webhook existe-t-il, est-il actif, vise-t-il toujours cette application. */
  async health(projectId: string, linkId: string): Promise<{ state: LinkHealthState }> {
    const link = await this.require(projectId, linkId)
    const client = this.clients.forConnection(link.connection)
    let stage: 'project' | 'hook' = 'project'
    try {
      const target = await client.project(link.gitlabProjectId)
      await this.refreshDisplay(link, target)
      if (link.hookSecretSealed === null) {
        return { state: 'no_webhook' }
      }
      if (link.hookId === null) {
        return { state: 'hook_missing' }
      }
      stage = 'hook'
      const hook = await client.hook(link.gitlabProjectId, link.hookId)
      if (hook.url !== undefined && hook.url !== hookUrlOf(this.config, link.id)) {
        return { state: 'hook_url_changed' }
      }

      return {
        state:
          hook.alert_status === undefined || hook.alert_status === 'executable'
            ? 'ok'
            : 'hook_disabled',
      }
    } catch (error) {
      return { state: healthOf(error, stage) }
    }
  }

  async require(projectId: string, linkId: string): Promise<LinkRecord> {
    const link = await this.repo.findInProject(projectId, linkId)
    if (link === null) {
      throw new NotFoundException()
    }

    return link
  }

  /** Garde à jour le nom, le chemin et la branche par défaut affichés. */
  async refreshDisplay(
    link: LinkRecord,
    target: {
      name: string
      path_with_namespace: string
      web_url: string
      default_branch?: string | null
    },
  ): Promise<void> {
    const patch: LinkPatch = {}
    if (target.name !== link.name) {
      patch.name = target.name
    }
    if (target.path_with_namespace !== link.path) {
      patch.path = target.path_with_namespace
    }
    if (target.web_url !== link.webUrl) {
      patch.webUrl = target.web_url
    }
    if ((target.default_branch ?? null) !== link.defaultBranch) {
      patch.defaultBranch = target.default_branch ?? null
    }
    if (Object.keys(patch).length > 0) {
      await this.repo.update(link.id, patch)
    }
  }

  /** GitLab ne peut pas appeler une adresse locale : le webhook n'a de sens que sur une adresse que d'autres machines joignent. */
  private requireReachableOrigin(): void {
    const origin = new URL(this.config.APP_ORIGIN)
    if (isLocalOnlyHost(origin.hostname)) {
      throw conflictWith('app_origin_unreachable', { origin: origin.origin })
    }
  }

  /** Crée le webhook du lien sur GitLab ; rend son identifiant. */
  private async registerHook(
    client: ReturnType<GitlabClients['forConnection']>,
    gitlabProjectId: number,
    linkId: string,
    secret: string,
  ): Promise<number> {
    try {
      return (await client.createHook(gitlabProjectId, hookUrlOf(this.config, linkId), secret)).id
    } catch (error) {
      throw fromHookCreation(error, new URL(this.config.APP_ORIGIN).origin)
    }
  }

  /** Retire le webhook d'un lien qui n'a pas pu être écrit ; rien à faire pour un lien sans webhook. */
  private async discardHook(
    client: ReturnType<GitlabClients['forConnection']>,
    gitlabProjectId: number,
    hookId: number | null,
  ): Promise<void> {
    if (hookId !== null) {
      await this.removeHook(client, gitlabProjectId, hookId)
    }
  }

  private async removeHook(
    client: ReturnType<GitlabClients['forConnection']>,
    gitlabProjectId: number,
    hookId: number,
  ): Promise<boolean> {
    try {
      await client.deleteHook(gitlabProjectId, hookId)

      return true
    } catch (error) {
      if (error instanceof GitlabRequestError && error.failure === 'not_found') {
        return true
      }
      this.logger.warn(`Webhook not removed from GitLab project ${gitlabProjectId}`)

      return false
    }
  }
}

const healthOf = (error: unknown, stage: 'project' | 'hook'): LinkHealthState => {
  if (!(error instanceof GitlabRequestError)) {
    return 'unreachable'
  }
  switch (error.failure) {
    case 'not_found':
      return stage === 'project' ? 'project_missing' : 'hook_missing'
    case 'unauthorized':
    case 'forbidden':
      return 'token_rejected'
    default:
      return 'unreachable'
  }
}
