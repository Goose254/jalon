import { COLLAB_PATH } from '@jalon/shared'
import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { AppModule } from '../../src/app.module.js'
import { configureApp } from '../../src/app.setup.js'
import { RouteAuditService } from '../../src/security/route-audit.service.js'
import type { RouteManifestEntry } from '../../src/security/route-audit.service.js'
import { parseLiveRegister, readLiveRegister } from '../support/exposure-register.js'
import type { RegisterRow } from '../support/exposure-register.js'

/** Routes `@Public` regroupées par identifiant d'exposition, chaque liste triée. */
const publicRoutesById = (manifest: readonly RouteManifestEntry[]): Record<string, string[]> => {
  const grouped: Record<string, string[]> = {}
  for (const entry of manifest) {
    if (entry.marker?.kind === 'public') {
      ;(grouped[entry.marker.exposureId] ??= []).push(`${entry.method} ${entry.path}`)
    }
  }
  for (const routes of Object.values(grouped)) {
    routes.sort()
  }

  return grouped
}

const registeredPublicRoutes = (rows: readonly RegisterRow[]): Record<string, string[]> => {
  const grouped: Record<string, string[]> = {}
  for (const row of rows.filter((candidate) => candidate.carriedBy === 'api:public')) {
    ;(grouped[row.id] ??= []).push(row.route)
  }
  for (const routes of Object.values(grouped)) {
    routes.sort()
  }

  return grouped
}

const internalRoutes = (manifest: readonly RouteManifestEntry[]): string[] =>
  manifest
    .filter((entry) => entry.marker?.kind === 'internal')
    .map((entry) => `${entry.method} ${entry.path}`)
    .sort()

describe("registre d'exposition", () => {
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

  it('liste exactement les routes @Public du code, identifiant par identifiant', () => {
    expect(publicRoutesById(manifest)).toEqual(registeredPublicRoutes(readLiveRegister()))
  })

  it('liste exactement les routes @Internal du code', () => {
    const registered = readLiveRegister()
      .filter((row) => row.carriedBy === 'api:internal')
      .map((row) => row.route)
      .sort()

    expect(internalRoutes(manifest)).toEqual(registered)
  })

  it('ne connaît que des porteuses prévues', () => {
    for (const row of readLiveRegister()) {
      expect(['web', 'api:public', 'api:internal', 'api:upgrade', 'api:token'], row.id).toContain(
        row.carriedBy,
      )
    }
  })

  it("liste l'API publique sur /api/v1/*, dont aucune route n'est ouverte et dont aucune autre route ne porte le préfixe", () => {
    const rows = readLiveRegister().filter((row) => row.carriedBy === 'api:token')
    const v1Routes = manifest.filter((entry) => entry.v1)

    expect(rows[0]).toEqual({ id: 'EXP-09', carriedBy: 'api:token', route: '/api/v1/*' })
    expect(v1Routes.length).toBeGreaterThan(0)
    for (const entry of v1Routes) {
      expect(['permission', 'authenticated'], `${entry.method} ${entry.path}`).toContain(
        entry.marker?.kind,
      )
    }
    expect(
      manifest.filter((entry) => !entry.v1 && entry.path.toLowerCase().startsWith('/api/v1/')),
    ).toEqual([])
  })

  it('liste le serveur MCP sur /api/mcp, route par route, sans aucune route ouverte ni autre route marquée', () => {
    const registered = readLiveRegister()
      .filter((row) => row.carriedBy === 'api:token' && row.route !== '/api/v1/*')
      .map((row) => `${row.id} ${row.route}`)
      .sort()
    const mcpRoutes = manifest.filter((entry) => entry.mcp)

    expect(registered).toEqual(
      mcpRoutes.map((entry) => `EXP-13 ${entry.method} ${entry.path}`).sort(),
    )
    expect(mcpRoutes.map((entry) => entry.path)).toEqual(['/api/mcp', '/api/mcp', '/api/mcp'])
    for (const entry of mcpRoutes) {
      expect(entry.marker?.kind, `${entry.method} ${entry.path}`).toBe('authenticated')
    }
    expect(manifest.filter((entry) => !entry.mcp && entry.path.startsWith('/api/mcp'))).toEqual([])
  })

  it("liste l'ouverture de la WebSocket de co-édition sur le chemin que le code écoute, et sur lui seul", () => {
    const upgrades = readLiveRegister().filter((row) => row.carriedBy === 'api:upgrade')

    expect(upgrades).toEqual([
      { id: 'EXP-08', carriedBy: 'api:upgrade', route: `GET ${COLLAB_PATH}` },
    ])
    expect(manifest.some((entry) => entry.path === COLLAB_PATH)).toBe(false)
  })
})

describe('lecture du registre', () => {
  const sample = [
    '## Ouvertures actives',
    '| Id | Porté par | Route |',
    '| --- | --- | --- |',
    '| EXP-01 | api:public | POST /api/a |',
    '| EXP-02 | web | |',
    '',
    '## Ouvertures prévues',
    '| EXP-09 | api:public | POST /api/z |',
  ].join('\n')

  it('ne lit que le tableau actif, première colonne comme identifiant', () => {
    expect(parseLiveRegister(sample)).toEqual([
      { id: 'EXP-01', carriedBy: 'api:public', route: 'POST /api/a' },
      { id: 'EXP-02', carriedBy: 'web', route: '' },
    ])
  })

  it('refuse un registre sans tableau actif ou avec une ligne en double', () => {
    expect(() => parseLiveRegister('# vide')).toThrow()
    expect(() =>
      parseLiveRegister(
        sample.replace('| EXP-02 | web | |', '| EXP-01 | api:public | POST /api/a |'),
      ),
    ).toThrow(/double/)
  })

  it('accepte un identifiant porté par plusieurs routes', () => {
    const several = sample.replace('| EXP-02 | web | |', '| EXP-01 | api:public | POST /api/c |')

    expect(registeredPublicRoutes(parseLiveRegister(several))).toEqual({
      'EXP-01': ['POST /api/a', 'POST /api/c'],
    })
  })

  const publicEntry = (path: string, exposureId: string): RouteManifestEntry => ({
    method: 'POST',
    path,
    handler: 'X.b',
    marker: { kind: 'public', exposureId },
    markerCount: 1,
    v1: false,
    mcp: false,
    guestSurface: null,
  })

  it('détecte un identifiant inconnu, une route en trop et une route manquante', () => {
    const registered = registeredPublicRoutes(parseLiveRegister(sample))

    expect(publicRoutesById([publicEntry('/api/b', 'EXP-77')])).not.toEqual(registered)
    expect(
      publicRoutesById([publicEntry('/api/a', 'EXP-01'), publicEntry('/api/extra', 'EXP-01')]),
    ).not.toEqual(registered)
    expect(publicRoutesById([])).not.toEqual(registered)
    expect(publicRoutesById([publicEntry('/api/a', 'EXP-01')])).toEqual(registered)
  })
})
