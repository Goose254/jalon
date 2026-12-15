import { describe, expect, it } from 'vitest'

import { RouteAuditService } from '../../../src/security/route-audit.service.js'
import {
  DoublyMarkedFixtureController,
  GuestDuplicateFixtureController,
  GuestOnPermissionFixtureController,
  MarkedFixtureController,
  McpOpenFixtureController,
  McpPathWithoutMarkFixtureController,
  UnknownMarkerFixtureController,
  UnmarkedFixtureController,
  V1FixtureController,
  V1OpenFixtureController,
  V1PathWithoutMarkFixtureController,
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
      'GET /api/fixture/guest authenticated',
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
      "sous /api/v1 sans la marque de l'API publique",
      V1PathWithoutMarkFixtureController,
      'GET /api/v1/leak (V1PathWithoutMarkFixtureController.leak)',
    ],
    [
      "ouverte dans l'API publique",
      V1OpenFixtureController,
      'GET /api/v1/open (V1OpenFixtureController.open)',
    ],
    [
      'sur /api/mcp sans la marque du serveur MCP',
      McpPathWithoutMarkFixtureController,
      'POST /api/mcp (McpPathWithoutMarkFixtureController.leak)',
    ],
    [
      'ouverte sur le serveur MCP',
      McpOpenFixtureController,
      'POST /api/mcp (McpOpenFixtureController.open)',
    ],
    [
      'ouverte aux invités sous une permission',
      GuestOnPermissionFixtureController,
      'GET /api/guest-permission (GuestOnPermissionFixtureController.leak)',
    ],
    [
      "dont l'identifiant d'ouverture aux invités est déjà pris",
      GuestDuplicateFixtureController,
      'GET /api/guest-twice (GuestDuplicateFixtureController.again)',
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

  it("marque l'API publique dans le manifeste, et elle seule", async () => {
    const app = await createSecuredApp([MarkedFixtureController, V1FixtureController])
    await app.init()

    const manifest = app.get(RouteAuditService).manifest()
    expect(manifest.filter((entry) => entry.v1).map((entry) => entry.path)).toEqual([
      '/api/v1/fixture/write',
    ])
    await app.close()
  })
})
