import {
  ForbiddenException,
  NotFoundException,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common'
import type { ExecutionContext } from '@nestjs/common'
import { describe, expect, it } from 'vitest'

import type { GrantRow } from '../../../src/authz/authz.types.js'
import type { McpBearerAuthenticator } from '../../../src/oauth/mcp-bearer.authenticator.js'
import { ProjectRefService } from '../../../src/projects/project-ref.service.js'
import { PermissionGuard } from '../../../src/security/permission.guard.js'
import type { Principal } from '../../../src/security/principal.js'
import { ROUTE_MARKERS_KEY } from '../../../src/security/route-markers.js'
import { SessionGuard } from '../../../src/security/session.guard.js'
import type { ApiTokenAuthenticator } from '../../../src/service-accounts/tokens/api-token-authenticator.service.js'
import { MarkedFixtureController } from '../../support/route-fixtures.js'
import {
  INSTANCE_ADMIN_GRANT,
  SecurityDoubles,
  TEST_CONFIG,
} from '../../support/security-doubles.js'

type ContextOptions = {
  handler?: () => unknown
  type?: string
  remoteAddress?: string | undefined
  broken?: boolean
  headers?: Record<string, string>
  params?: Record<string, unknown>
  principal?: Principal
}

const contextOf = ({
  handler,
  type = 'http',
  remoteAddress,
  broken = false,
  headers = {},
  params = {},
  principal,
}: ContextOptions): ExecutionContext =>
  ({
    getType: () => type,
    getHandler: () => {
      if (broken) {
        throw new Error('contexte illisible')
      }
      return handler ?? (() => undefined)
    },
    getClass: () => MarkedFixtureController,
    switchToHttp: () => ({
      getRequest: () => ({
        socket: { remoteAddress },
        headers,
        params,
        principal,
        ip: '127.0.0.1',
      }),
    }),
  }) as unknown as ExecutionContext

const proto = MarkedFixtureController.prototype

const SESSION_ID = 'a'.repeat(43)
const cookieOf = (id: string): Record<string, string> => ({ cookie: `jalon_sid=${id}` })

const guardWith = (doubles: SecurityDoubles): SessionGuard =>
  new SessionGuard(
    TEST_CONFIG,
    doubles.asSessionService(),
    doubles.asUserService(),
    {
      authenticate: () => Promise.reject(new UnauthorizedException()),
    } as unknown as ApiTokenAuthenticator,
    {
      authenticate: () => Promise.reject(new UnauthorizedException()),
    } as unknown as McpBearerAuthenticator,
    doubles.asGuestSwitch(),
    doubles.asRateLimits(),
  )

describe('SessionGuard', () => {
  it('laisse passer @Public et @Internal', async () => {
    const guard = guardWith(new SecurityDoubles())

    await expect(guard.canActivate(contextOf({ handler: proto.open }))).resolves.toBe(true)
    await expect(guard.canActivate(contextOf({ handler: proto.internal }))).resolves.toBe(true)
  })

  it.each(['session', 'permission', 'helper'] as const)(
    'refuse en 401 la méthode %s sans cookie',
    async (name) => {
      const guard = guardWith(new SecurityDoubles())

      await expect(guard.canActivate(contextOf({ handler: proto[name] }))).rejects.toThrow(
        UnauthorizedException,
      )
    },
  )

  it('refuse un contexte non HTTP et une exception interne', async () => {
    const guard = guardWith(new SecurityDoubles())

    await expect(
      guard.canActivate(contextOf({ type: 'rpc', handler: proto.open })),
    ).rejects.toThrow(UnauthorizedException)
    await expect(guard.canActivate(contextOf({ broken: true }))).rejects.toThrow(
      UnauthorizedException,
    )
  })

  it.each([
    ['un identifiant mal formé', 'trop-court'],
    ['un identifiant inconnu', 'b'.repeat(43)],
  ])('refuse en 401 %s', async (_label, id) => {
    const doubles = new SecurityDoubles()
    doubles.addUser({ id: 'u1' })
    doubles.addSession('u1', SESSION_ID)

    await expect(
      guardWith(doubles).canActivate(contextOf({ handler: proto.session, headers: cookieOf(id) })),
    ).rejects.toThrow(UnauthorizedException)
  })

  it('refuse en 401 deux cookies du même nom', async () => {
    const doubles = new SecurityDoubles()
    doubles.addUser({ id: 'u1' })
    doubles.addSession('u1', SESSION_ID)
    const headers = { cookie: `jalon_sid=${SESSION_ID}; jalon_sid=${'b'.repeat(43)}` }

    await expect(
      guardWith(doubles).canActivate(contextOf({ handler: proto.session, headers })),
    ).rejects.toThrow(UnauthorizedException)
  })

  it.each(['deactivated', 'invited'] as const)('refuse en 401 un compte %s', async (status) => {
    const doubles = new SecurityDoubles()
    doubles.addUser({ id: 'u1', status })
    doubles.addSession('u1', SESSION_ID)

    await expect(
      guardWith(doubles).canActivate(
        contextOf({ handler: proto.session, headers: cookieOf(SESSION_ID) }),
      ),
    ).rejects.toThrow(UnauthorizedException)
  })

  it('refuse en 401 une session dont le compte a disparu', async () => {
    const doubles = new SecurityDoubles()
    doubles.addSession('absent', SESSION_ID)

    await expect(
      guardWith(doubles).canActivate(
        contextOf({ handler: proto.session, headers: cookieOf(SESSION_ID) }),
      ),
    ).rejects.toThrow(UnauthorizedException)
  })

  it('refuse en 401 (et non 500) quand Valkey est en panne', async () => {
    const doubles = new SecurityDoubles()
    doubles.addUser({ id: 'u1' })
    doubles.addSession('u1', SESSION_ID)
    doubles.failSessions = true

    await expect(
      guardWith(doubles).canActivate(
        contextOf({ handler: proto.session, headers: cookieOf(SESSION_ID) }),
      ),
    ).rejects.toThrow(UnauthorizedException)
  })

  it('pose le principal pour une session valable', async () => {
    const doubles = new SecurityDoubles()
    doubles.addUser({ id: 'u1', isInstanceAdmin: true })
    doubles.addSession('u1', SESSION_ID)
    const request: { headers: Record<string, string>; principal?: Principal } = {
      headers: cookieOf(SESSION_ID),
    }
    const context = {
      getType: () => 'http',
      getHandler: () => proto.session,
      getClass: () => MarkedFixtureController,
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext

    await expect(guardWith(doubles).canActivate(context)).resolves.toBe(true)
    expect(request.principal).toEqual({
      userId: 'u1',
      sessionId: SESSION_ID,
      isInstanceAdmin: true,
    })
  })
})

describe('SessionGuard et les invités', () => {
  const guestDoubles = (): SecurityDoubles => {
    const doubles = new SecurityDoubles()
    doubles.addUser({ id: 'g1', kind: 'guest' })
    doubles.addSession('g1', SESSION_ID, { method: 'local', guest: true })

    return doubles
  }
  const asGuest = (doubles: SecurityDoubles, handler: () => unknown): Promise<boolean> =>
    guardWith(doubles).canActivate(contextOf({ handler, headers: cookieOf(SESSION_ID) }))

  it('admet un invité sur une route @GuestAllowed et pose un principal invité', async () => {
    const doubles = guestDoubles()
    const request: { headers: Record<string, string>; principal?: Principal } = {
      headers: cookieOf(SESSION_ID),
    }
    const context = {
      getType: () => 'http',
      getHandler: () => proto.guestOpen,
      getClass: () => MarkedFixtureController,
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext

    await expect(guardWith(doubles).canActivate(context)).resolves.toBe(true)
    expect(request.principal).toEqual({
      userId: 'g1',
      sessionId: SESSION_ID,
      isInstanceAdmin: false,
      guest: true,
    })
  })

  it.each(['session', 'sessionWrite', 'permission', 'instancePermission'] as const)(
    'refuse en 403 un invité sur la route %s, qui ne porte pas @GuestAllowed',
    async (name) => {
      await expect(asGuest(guestDoubles(), proto[name])).rejects.toThrow(ForbiddenException)
    },
  )

  it("refuse en 401 la session d'un invité quand l'instance n'accepte plus d'invités", async () => {
    const doubles = guestDoubles()
    doubles.guestsEnabled = false

    await expect(asGuest(doubles, proto.guestOpen)).rejects.toThrow(UnauthorizedException)
  })

  it("refuse en 401 une session d'invité ouverte par le fournisseur, ou sans la marque d'invité", async () => {
    const byProvider = new SecurityDoubles()
    byProvider.addUser({ id: 'g1', kind: 'guest' })
    byProvider.addSession('g1', SESSION_ID, { method: 'gitlab', guest: true })
    const unmarked = new SecurityDoubles()
    unmarked.addUser({ id: 'g1', kind: 'guest' })
    unmarked.addSession('g1', SESSION_ID)

    await expect(asGuest(byProvider, proto.guestOpen)).rejects.toThrow(UnauthorizedException)
    await expect(asGuest(unmarked, proto.guestOpen)).rejects.toThrow(UnauthorizedException)
  })

  it("refuse en 401 la marque d'invité sur la session d'une personne", async () => {
    const doubles = new SecurityDoubles()
    doubles.addUser({ id: 'u1' })
    doubles.addSession('u1', SESSION_ID, { method: 'local', guest: true })

    await expect(asGuest(doubles, proto.session)).rejects.toThrow(UnauthorizedException)
  })

  it('refuse en 429 un invité qui dépasse sa limite de débit', async () => {
    const doubles = guestDoubles()
    doubles.guestBudget = 1

    await expect(asGuest(doubles, proto.guestOpen)).resolves.toBe(true)
    await expect(asGuest(doubles, proto.guestOpen)).rejects.toMatchObject({ status: 429 })
  })

  it('laisse une personne passer sur une route ouverte aux invités, sans la marquer comme invitée', async () => {
    const doubles = new SecurityDoubles()
    doubles.addUser({ id: 'u1' })
    doubles.addSession('u1', SESSION_ID)

    await expect(asGuest(doubles, proto.guestOpen)).resolves.toBe(true)
  })
})

const PROJECT = '00000000-0000-7000-8000-0000000000aa'
const OTHER_PROJECT = '00000000-0000-7000-8000-0000000000bb'

const projectGrant = (slug: string, scopeId: string): GrantRow => ({
  roleSlug: slug,
  roleScope: 'project',
  isSystem: true,
  roleKeys: [],
  scopeType: 'project',
  scopeId,
})

const callerOf = (id: string): Principal => ({ userId: id, sessionId: 's', isInstanceAdmin: false })

describe('PermissionGuard', () => {
  const doubles = new SecurityDoubles()
  doubles.addUser({ id: 'admin' })
  doubles.addUser({ id: 'member' })
  doubles.addUser({ id: 'viewer' })
  doubles.addUser({ id: 'nobody' })
  doubles.addUser({ id: 'gone', status: 'deactivated' })
  doubles.addGrant('admin', INSTANCE_ADMIN_GRANT)
  doubles.addGrant('gone', INSTANCE_ADMIN_GRANT)
  doubles.addGrant('member', projectGrant('project-member', PROJECT))
  doubles.addGrant('viewer', projectGrant('project-viewer', PROJECT))
  const guard = new PermissionGuard(doubles.asAuthzService(), {} as ProjectRefService)
  const run = (
    handler: () => unknown,
    id: string | undefined,
    params: Record<string, unknown> = {},
  ): Promise<boolean> =>
    Promise.resolve(
      guard.canActivate(
        contextOf({ handler, params, principal: id === undefined ? undefined : callerOf(id) }),
      ),
    )

  it('refuse en 403 un gestionnaire sans marqueur', async () => {
    await expect(run(proto.helper, 'admin')).rejects.toThrow(ForbiddenException)
  })

  it("refuse encore en 403 un principal invité hors d'une route @GuestAllowed", async () => {
    const guestCall = (handler: () => unknown): Promise<boolean> =>
      Promise.resolve(
        guard.canActivate(
          contextOf({ handler, principal: { ...callerOf('nobody'), guest: true } }),
        ),
      )

    await expect(guestCall(proto.session)).rejects.toThrow(ForbiddenException)
    await expect(guestCall(proto.open)).rejects.toThrow(ForbiddenException)
    await expect(guestCall(proto.instancePermission)).rejects.toThrow(ForbiddenException)
    await expect(guestCall(proto.guestOpen)).resolves.toBe(true)
  })

  it('refuse en 403 une clé inconnue du catalogue : le marqueur est invalide', async () => {
    class Unknown {
      @SetMetadata(ROUTE_MARKERS_KEY, [{ kind: 'permission', key: 'inconnue.cle', options: {} }])
      route(): void {}
    }

    await expect(run(Unknown.prototype.route, 'admin')).rejects.toThrow(ForbiddenException)
  })

  it("refuse en 403 une clé de projet sans projet et une clé d'instance avec un projet", async () => {
    class Mismatch {
      @SetMetadata(ROUTE_MARKERS_KEY, [{ kind: 'permission', key: 'issue.create', options: {} }])
      projectWithout(): void {}
      @SetMetadata(ROUTE_MARKERS_KEY, [
        {
          kind: 'permission',
          key: 'instance.users.manage',
          options: { project: 'params.projectId' },
        },
      ])
      instanceWith(): void {}
    }

    await expect(run(Mismatch.prototype.projectWithout, 'admin')).rejects.toThrow(
      ForbiddenException,
    )
    await expect(
      run(Mismatch.prototype.instanceWith, 'admin', { projectId: PROJECT }),
    ).rejects.toThrow(ForbiddenException)
  })

  it("refuse en 403 sans principal, et à qui n'a aucun accord ou n'est pas actif", async () => {
    for (const id of [undefined, 'nobody', 'gone', 'inconnu']) {
      await expect(run(proto.instancePermission, id)).rejects.toThrow(ForbiddenException)
    }
  })

  it("accorde une clé d'instance à qui la tient", async () => {
    await expect(run(proto.instancePermission, 'admin')).resolves.toBe(true)
  })

  it('une clé de projet : 404 hors lecture, 403 en lecture sans la clé, accord avec la clé', async () => {
    const params = { projectId: PROJECT }

    await expect(run(proto.permission, 'nobody', params)).rejects.toThrow(NotFoundException)
    await expect(run(proto.permission, 'admin', params)).rejects.toThrow(NotFoundException)
    await expect(run(proto.permission, 'member', { projectId: OTHER_PROJECT })).rejects.toThrow(
      NotFoundException,
    )
    await expect(run(proto.permission, 'viewer', params)).rejects.toThrow(ForbiddenException)
    await expect(run(proto.permission, 'member', params)).resolves.toBe(true)
  })

  it('traite un identifiant de projet mal formé comme un projet inconnu', async () => {
    await expect(run(proto.permission, 'member', { projectId: 'pas-un-id' })).rejects.toThrow(
      NotFoundException,
    )
  })

  it('refuse en 403 quand le paramètre de projet manque de la requête', async () => {
    for (const params of [{}, { projectId: '' }, { projectId: ['a'] }]) {
      await expect(run(proto.permission, 'member', params)).rejects.toThrow(ForbiddenException)
    }
  })

  it('refuse en 403 (et non 500) quand la base des accords est en panne', async () => {
    const broken = new SecurityDoubles()
    broken.addUser({ id: 'admin' })
    broken.addGrant('admin', INSTANCE_ADMIN_GRANT)
    broken.failGrants = true
    const failing = new PermissionGuard(broken.asAuthzService(), {} as ProjectRefService)

    await expect(
      Promise.resolve(
        failing.canActivate(
          contextOf({ handler: proto.instancePermission, principal: callerOf('admin') }),
        ),
      ),
    ).rejects.toThrow(ForbiddenException)
  })

  it("applique @Internal sur l'adresse de la socket seulement", async () => {
    await expect(
      Promise.resolve(
        guard.canActivate(contextOf({ handler: proto.internal, remoteAddress: '127.0.0.1' })),
      ),
    ).resolves.toBe(true)
    await expect(
      Promise.resolve(
        guard.canActivate(contextOf({ handler: proto.internal, remoteAddress: '10.0.0.5' })),
      ),
    ).rejects.toThrow(UnauthorizedException)
    await expect(
      Promise.resolve(
        guard.canActivate(contextOf({ handler: proto.internal, remoteAddress: undefined })),
      ),
    ).rejects.toThrow(UnauthorizedException)
  })

  it('refuse un contexte non HTTP et une exception interne', async () => {
    await expect(
      Promise.resolve(guard.canActivate(contextOf({ type: 'ws', handler: proto.open }))),
    ).rejects.toThrow(ForbiddenException)
    await expect(Promise.resolve(guard.canActivate(contextOf({ broken: true })))).rejects.toThrow(
      ForbiddenException,
    )
  })
})
