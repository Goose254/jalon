// -- Imports bibliothèques --
import { Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { ConnectionRepo } from './connection.repo.js'
import type { CreateConnectionBody, UpdateConnectionBody } from './connection.schemas.js'
import type {
  ConnectionChoice,
  ConnectionPatch,
  ConnectionRecord,
  ConnectionView,
} from './connection.types.js'
import { GitlabClients } from './gitlab-clients.service.js'
import { AuditService } from '../../audit/audit.service.js'
import type { AuthzCaller } from '../../authz/authz.service.js'
import { conflict } from '../../authz/conflict.js'
import { SecretBoxService } from '../../crypto/secret-box.service.js'
import { AddressRefusal, checkAddress, checkResolvedHost } from '../client/address-policy.js'
import { gitlabBadRequest, rethrowGitlab } from '../gitlab-refusal.js'

const toView = (record: ConnectionRecord, linkCount: number): ConnectionView => ({
  id: record.id,
  name: record.name,
  baseUrl: record.baseUrl,
  tokenHint: record.tokenHint,
  tokenExpiresAt: record.tokenExpiresAt,
  scopes: record.scopes,
  bot: { id: record.botUserId, username: record.botUsername, name: record.botName },
  linkCount,
  createdAt: record.createdAt,
})

/** Connexions GitLab de l'instance : chaque création ou changement de jeton est vérifié auprès de GitLab. */
@Injectable()
export class ConnectionService {
  constructor(
    private readonly repo: ConnectionRepo,
    private readonly clients: GitlabClients,
    private readonly secrets: SecretBoxService,
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<{ connections: ConnectionView[] }> {
    const rows = await this.repo.list()

    return { connections: rows.map((row) => toView(row.record, row.linkCount)) }
  }

  /** Les connexions à proposer pour relier un projet : nom et adresse seulement. */
  async choices(): Promise<{ connections: ConnectionChoice[] }> {
    const rows = await this.repo.list()

    return {
      connections: rows.map(({ record }) => ({
        id: record.id,
        name: record.name,
        baseUrl: record.baseUrl,
      })),
    }
  }

  async create(caller: AuthzCaller, body: CreateConnectionBody): Promise<ConnectionView> {
    const baseUrl = await this.checkedBase(body.baseUrl)
    const verified = await this.verify(baseUrl, body.token)
    const record = await this.repo.create({
      name: body.name,
      baseUrl,
      tokenSealed: this.secrets.seal(body.token),
      tokenHint: body.token.slice(-4),
      ...verified,
    })
    await this.audit.record({
      actorId: caller.userId,
      action: 'integration.connection_created',
      targetType: 'gitlab_connection',
      targetId: record.id,
      data: { name: record.name, baseUrl: record.baseUrl },
    })

    return toView(record, 0)
  }

  async update(
    caller: AuthzCaller,
    id: string,
    body: UpdateConnectionBody,
  ): Promise<ConnectionView> {
    const current = await this.require(id)
    const linkCount = await this.repo.countLinks(id)
    const patch: ConnectionPatch = {}
    if (body.name !== undefined) {
      patch.name = body.name
    }
    const baseUrl =
      body.baseUrl === undefined ? current.baseUrl : await this.checkedBase(body.baseUrl)
    if (baseUrl !== current.baseUrl && linkCount > 0) {
      throw conflict('connection_in_use')
    }
    if (body.token !== undefined || baseUrl !== current.baseUrl) {
      const token = body.token ?? this.secrets.open(current.tokenSealed)
      Object.assign(patch, await this.verify(baseUrl, token), { baseUrl })
      if (body.token !== undefined) {
        patch.tokenSealed = this.secrets.seal(body.token)
        patch.tokenHint = body.token.slice(-4)
      }
    }
    const updated = await this.repo.update(id, patch)
    if (updated === null) {
      throw new NotFoundException()
    }
    await this.audit.record({
      actorId: caller.userId,
      action: 'integration.connection_updated',
      targetType: 'gitlab_connection',
      targetId: id,
      data: { fields: Object.keys(body).sort() },
    })

    return toView(updated, linkCount)
  }

  async remove(caller: AuthzCaller, id: string): Promise<void> {
    const current = await this.require(id)
    if ((await this.repo.countLinks(id)) > 0) {
      throw conflict('connection_in_use')
    }
    if (!(await this.repo.delete(id))) {
      throw new NotFoundException()
    }
    await this.audit.record({
      actorId: caller.userId,
      action: 'integration.connection_deleted',
      targetType: 'gitlab_connection',
      targetId: id,
      data: { name: current.name, baseUrl: current.baseUrl },
    })
  }

  private async require(id: string): Promise<ConnectionRecord> {
    const record = await this.repo.find(id)
    if (record === null) {
      throw new NotFoundException()
    }

    return record
  }

  /** L'adresse saisie ramenée à l'origine et au préfixe de chemin éventuel, après le contrôle de la politique. */
  private async checkedBase(raw: string): Promise<string> {
    try {
      const url = checkAddress(raw, this.clients.policy)
      await checkResolvedHost(url.hostname, this.clients.policy)

      return `${url.origin}${url.pathname.replace(/\/+$/, '')}`
    } catch (error) {
      if (error instanceof AddressRefusal) {
        throw gitlabBadRequest(
          error.code === 'https_required'
            ? 'address_https_required'
            : error.code === 'private_network'
              ? 'address_private_network'
              : 'address_invalid',
        )
      }
      throw error
    }
  }

  /** Appelle GitLab avec le jeton : l'identité du robot, et ses portées et son échéance quand la version les expose. */
  private async verify(
    baseUrl: string,
    token: string,
  ): Promise<
    Pick<ConnectionRecord, 'botUserId' | 'botUsername' | 'botName' | 'scopes' | 'tokenExpiresAt'>
  > {
    const client = this.clients.forToken(baseUrl, token)
    try {
      const user = await client.currentUser()
      const info = await client.tokenInfo()
      if (info !== null && !info.scopes.includes('api')) {
        throw gitlabBadRequest('token_scope_missing')
      }

      return {
        botUserId: user.id,
        botUsername: user.username,
        botName: user.name,
        scopes: info?.scopes ?? null,
        tokenExpiresAt: info?.expires_at == null ? null : new Date(info.expires_at),
      }
    } catch (error) {
      return rethrowGitlab(error)
    }
  }
}
