// -- Imports bibliothèques --
import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common'
import { z } from 'zod'

// -- Imports internes --
import { redirectWith } from './authorization-request.js'
import { AuthorizationStore } from './authorization-store.js'
import { ConnectionRepo } from './connection.repo.js'
import { OAuthClientRepo } from './oauth-client.repo.js'
import { issuerOf } from './oauth-urls.js'
import { MAX_CONNECTIONS_PER_PERSON, MAX_LIMIT_ENTRIES } from './oauth.constants.js'
import type { ConnectionLimits, OAuthClientRecord, PendingAuthorization } from './oauth.types.js'
import { isLoopbackRedirect, redirectHostOf } from './redirect-uri.js'
import { AuditService } from '../audit/audit.service.js'
import { AuthzService } from '../authz/authz.service.js'
import { conflict } from '../authz/conflict.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'

/** Ce que l'écran de consentement montre : le client tel qu'il s'est déclaré, et ce que la personne peut choisir. */
export type ConsentView = {
  client: { name: string | null; redirectHost: string; loopback: boolean; registeredAt: Date }
  offersWrite: boolean
  projects: { id: string; key: string; name: string }[]
  spaces: { id: string; key: string; name: string }[]
}

const ids = z.array(z.uuid()).max(MAX_LIMIT_ENTRIES)

export const decisionBody = z.discriminatedUnion('approve', [
  z.strictObject({ approve: z.literal(false) }),
  z.strictObject({
    approve: z.literal(true),
    access: z.enum(['read', 'write']),
    projects: ids.optional(),
    spaces: ids.optional(),
  }),
])

export type DecisionBody = z.infer<typeof decisionBody>

/** Qui décide : la personne de la session, depuis le navigateur qui a ouvert la demande. */
export type Decider = { userId: string; binder: string | null; ip: string | null }

/**
 * L'écran de consentement : la demande gardée côté serveur, lue par la personne connectée dans le navigateur qui l'a
 * ouverte, puis sa décision. Approuver délivre un code lié au client, à l'adresse de retour, au défi PKCE, à la
 * ressource et à ce que la personne a choisi ; refuser rend `access_denied` au client. La demande ne sert qu'une fois.
 */
@Injectable()
export class ConsentService {
  constructor(
    @Inject(APP_CONFIG) private readonly config: Env,
    private readonly store: AuthorizationStore,
    private readonly clients: OAuthClientRepo,
    private readonly connections: ConnectionRepo,
    private readonly authz: AuthzService,
    private readonly audit: AuditService,
  ) {}

  async view(requestId: string, decider: Decider): Promise<ConsentView> {
    const { request, client } = await this.pending(requestId, decider)
    const choices = await this.choicesOf(decider.userId)
    const names = await this.connections.namesOf(choices.projects, choices.spaces)
    const named = (id: string): { id: string; key: string; name: string }[] => {
      const found = names.get(id)

      return found === undefined ? [] : [{ id, key: found.key, name: found.name }]
    }
    const byKey = (a: { key: string }, b: { key: string }): number => a.key.localeCompare(b.key)

    return {
      client: {
        name: client.name,
        redirectHost: redirectHostOf(request.redirectTarget),
        loopback: isLoopbackRedirect(request.redirectTarget),
        registeredAt: client.createdAt,
      },
      offersWrite: request.offersWrite,
      projects: choices.projects.flatMap(named).sort(byKey),
      spaces: choices.spaces.flatMap(named).sort(byKey),
    }
  }

  /** La décision : l'adresse vers laquelle le navigateur repart, avec le code ou le refus. */
  async decide(
    requestId: string,
    decider: Decider,
    body: DecisionBody,
  ): Promise<{ redirect: string }> {
    const { request, client } = await this.pending(requestId, decider)
    if (!body.approve) {
      await this.consume(requestId)
      await this.record(decider, 'oauth.refuse', client.name, request.clientId, {})

      return { redirect: this.back(request, { error: 'access_denied' }) }
    }
    if (body.access === 'write' && !request.offersWrite) {
      throw new BadRequestException('Requête invalide.')
    }
    const limits = await this.limitsOf(decider.userId, body)
    if (
      (await this.connections.countLive(decider.userId, new Date())) >= MAX_CONNECTIONS_PER_PERSON
    ) {
      throw conflict('connection_limit')
    }
    await this.consume(requestId)
    const code = await this.store.issueCode({
      userId: decider.userId,
      clientDbId: request.clientDbId,
      clientId: request.clientId,
      redirectUri: request.redirectUri,
      codeChallenge: request.codeChallenge,
      resource: request.resource,
      access: body.access,
      limits,
    })
    await this.record(decider, 'oauth.approve', client.name, request.clientId, {
      access: body.access,
      projects: limits === null ? null : limits.projects.length,
      spaces: limits === null ? null : limits.spaces.length,
    })

    return { redirect: this.back(request, { code }) }
  }

  /** La demande et son client ; un client disparu depuis (purgé, remplacé) rend la demande caduque. */
  private async pending(
    requestId: string,
    decider: Decider,
  ): Promise<{ request: PendingAuthorization; client: OAuthClientRecord }> {
    const request = await this.store.readRequest(requestId, decider.binder)
    const client = request === null ? null : await this.clients.findByClientId(request.clientId)
    if (request === null || client === null || client.id !== request.clientDbId) {
      throw new NotFoundException()
    }

    return { request, client }
  }

  private async consume(requestId: string): Promise<void> {
    if (!(await this.store.consumeRequest(requestId))) {
      throw new NotFoundException()
    }
  }

  /** Projets et espaces autonomes que la personne lit : ce qu'elle peut choisir, et rien d'autre. */
  private async choicesOf(userId: string): Promise<{ projects: string[]; spaces: string[] }> {
    const [projects, scope] = await Promise.all([
      this.authz.readableProjectIds({ userId }),
      this.authz.readableSpaceScope({ userId }),
    ])

    return { projects, spaces: scope.spaceIds }
  }

  /** Les limites choisies, comprises dans ce que la personne lit ; aucune liste : tous ses projets et espaces. */
  private async limitsOf(userId: string, body: DecisionBody): Promise<ConnectionLimits> {
    if (!body.approve || (body.projects === undefined && body.spaces === undefined)) {
      return null
    }
    const projects = [...new Set(body.projects ?? [])]
    const spaces = [...new Set(body.spaces ?? [])]
    const choices = await this.choicesOf(userId)
    if (
      projects.length + spaces.length === 0 ||
      !projects.every((id) => choices.projects.includes(id)) ||
      !spaces.every((id) => choices.spaces.includes(id))
    ) {
      throw new BadRequestException('Requête invalide.')
    }

    return { projects, spaces }
  }

  private back(request: PendingAuthorization, params: Record<string, string>): string {
    return redirectWith(
      request.redirectTarget,
      { ...params, state: request.state },
      issuerOf(this.config),
    )
  }

  private record(
    decider: Decider,
    action: string,
    clientName: string | null,
    clientId: string,
    extra: Record<string, string | number | null>,
  ): Promise<void> {
    return this.audit.record({
      actorId: decider.userId,
      action,
      targetType: 'user',
      targetId: decider.userId,
      data: { client: clientName, clientId, ...extra },
      ip: decider.ip,
    })
  }
}
