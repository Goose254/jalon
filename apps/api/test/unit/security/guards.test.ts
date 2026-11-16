import { ForbiddenException, UnauthorizedException } from '@nestjs/common'
import type { ExecutionContext } from '@nestjs/common'
import { describe, expect, it } from 'vitest'

import { PermissionGuard } from '../../../src/security/permission.guard.js'
import type { Principal } from '../../../src/security/principal.js'
import { SessionGuard } from '../../../src/security/session.guard.js'
import { MarkedFixtureController } from '../../support/route-fixtures.js'
import { SecurityDoubles, TEST_CONFIG } from '../../support/security-doubles.js'

type ContextOptions = {
  handler?: () => unknown
  type?: string
  remoteAddress?: string | undefined
  broken?: boolean
  headers?: Record<string, string>
  principal?: Principal
}

const contextOf = ({
  handler,
  type = 'http',
  remoteAddress,
  broken = false,
  headers = {},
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
      getRequest: () => ({ socket: { remoteAddress }, headers, principal, ip: '127.0.0.1' }),
    }),
  }) as unknown as ExecutionContext

const proto = MarkedFixtureController.prototype

const SESSION_ID = 'a'.repeat(43)
const cookieOf = (id: string): Record<string, string> => ({ cookie: `jalon_sid=${id}` })

const guardWith = (doubles: SecurityDoubles): SessionGuard =>
  new SessionGuard(TEST_CONFIG, doubles.asSessionService(), doubles.asUserService())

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

describe('PermissionGuard', () => {
  const guard = new PermissionGuard()

  it('refuse en 403 un gestionnaire sans marqueur', () => {
    expect(() => guard.canActivate(contextOf({ handler: proto.helper }))).toThrow(
      ForbiddenException,
    )
  })

  it("refuse en 403 @RequirePermission sans principal ou pour un principal qui n'est pas administrateur", () => {
    const member: Principal = { userId: 'u', sessionId: 's', isInstanceAdmin: false }

    expect(() => guard.canActivate(contextOf({ handler: proto.permission }))).toThrow(
      ForbiddenException,
    )
    expect(() =>
      guard.canActivate(contextOf({ handler: proto.permission, principal: member })),
    ).toThrow(ForbiddenException)
  })

  it('accorde @RequirePermission("instance.*") au seul administrateur et refuse toute autre clé', () => {
    const admin: Principal = { userId: 'u', sessionId: 's', isInstanceAdmin: true }

    expect(
      guard.canActivate(contextOf({ handler: proto.instancePermission, principal: admin })),
    ).toBe(true)
    expect(() =>
      guard.canActivate(contextOf({ handler: proto.permission, principal: admin })),
    ).toThrow(ForbiddenException)
  })

  it("applique @Internal sur l'adresse de la socket seulement", () => {
    expect(
      guard.canActivate(contextOf({ handler: proto.internal, remoteAddress: '127.0.0.1' })),
    ).toBe(true)
    expect(() =>
      guard.canActivate(contextOf({ handler: proto.internal, remoteAddress: '10.0.0.5' })),
    ).toThrow(UnauthorizedException)
    expect(() =>
      guard.canActivate(contextOf({ handler: proto.internal, remoteAddress: undefined })),
    ).toThrow(UnauthorizedException)
  })

  it('refuse un contexte non HTTP et une exception interne', () => {
    expect(() => guard.canActivate(contextOf({ type: 'ws', handler: proto.open }))).toThrow(
      ForbiddenException,
    )
    expect(() => guard.canActivate(contextOf({ broken: true }))).toThrow(ForbiddenException)
  })
})
