import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { AppModule } from '../../src/app.module.js'
import { configureApp } from '../../src/app.setup.js'
import { RouteAuditService } from '../../src/security/route-audit.service.js'
import type { RouteManifestEntry } from '../../src/security/route-audit.service.js'
import { parseGuestSurface, readGuestSurface } from '../support/guest-surface-register.js'

const surfaceOf = (manifest: readonly RouteManifestEntry[]): Record<string, string> =>
  Object.fromEntries(
    manifest
      .filter((entry) => entry.guestSurface !== null)
      .map((entry) => [entry.guestSurface, `${entry.method} ${entry.path}`]),
  )

describe('registre de la surface invitée', () => {
  let app: INestApplication
  let manifest: readonly RouteManifestEntry[]

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
    app = moduleRef.createNestApplication()
    configureApp(app)
    await app.init()
    manifest = app.get(RouteAuditService).manifest()
  })

  afterAll(async () => {
    await app.close()
  })

  it('liste exactement les routes @GuestAllowed du code, identifiant par identifiant', () => {
    const registered = Object.fromEntries(readGuestSurface().map((row) => [row.id, row.route]))

    expect(surfaceOf(manifest)).toEqual(registered)
  })

  it("n'ouvre aux invités que des routes authentifiées hors de l'API publique, du MCP et d'OAuth", () => {
    for (const entry of manifest.filter((candidate) => candidate.guestSurface !== null)) {
      expect(entry.marker?.kind, entry.path).toBe('authenticated')
      expect(entry.path.startsWith('/api/v1'), entry.path).toBe(false)
      expect(entry.path.startsWith('/api/mcp'), entry.path).toBe(false)
      expect(entry.path.startsWith('/api/oauth'), entry.path).toBe(false)
    }
  })

  it('refuse un registre où un identifiant figure deux fois', () => {
    const doubled = ['## Surface active', '| GST-01 | GET | /a |', '| GST-01 | GET | /b |'].join(
      '\n',
    )

    expect(() => parseGuestSurface(doubled)).toThrow()
  })
})
