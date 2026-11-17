import { describe, expect, it } from 'vitest'

import { RouteAuditService } from '../../../src/security/route-audit.service.js'
import {
  DoublyMarkedFixtureController,
  MarkedFixtureController,
  UnknownMarkerFixtureController,
  UnmarkedFixtureController,
} from '../../support/route-fixtures.js'
import { createSecuredApp } from '../../support/secured-app.js'

describe('audit des routes au démarrage', () => {
  it('démarre quand chaque route porte un marqueur et ignore les méthodes qui ne sont pas des routes', async () => {
    const app = await createSecuredApp([MarkedFixtureController])
    await app.init()

    const manifest = app.get(RouteAuditService).manifest()
    expect(
      manifest.map((entry) => `${entry.method} ${entry.path} ${entry.marker?.kind}`).sort(),
    ).toEqual([
      'GET /api/fixture/authenticated authenticated',
      'GET /api/fixture/internal internal',
      'GET /api/fixture/public public',
      'POST /api/fixture/authenticated-write authenticated',
      'POST /api/fixture/instance-permission permission',
      'POST /api/fixture/permission/:projectId permission',
      'POST /api/fixture/public-write public',
    ])
    await app.close()
  })

  it.each([
    [
      'sans marqueur',
      UnmarkedFixtureController,
      'GET /api/unmarked (UnmarkedFixtureController.forgotten)',
    ],
    [
      'avec deux marqueurs',
      DoublyMarkedFixtureController,
      'GET /api/double (DoublyMarkedFixtureController.twice)',
    ],
    [
      'avec un marqueur inconnu',
      UnknownMarkerFixtureController,
      'GET /api/unknown (UnknownMarkerFixtureController.strange)',
    ],
  ])('refuse de démarrer pour une route %s', async (_label, controller, expected) => {
    const app = await createSecuredApp([MarkedFixtureController, controller])

    await expect(app.init()).rejects.toThrow(expected)
  })
})
