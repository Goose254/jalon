import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { V1_MATRIX } from './matrix.v1.js'
import type { V1Expectation } from './matrix.v1.js'
import { seedWorld } from './world.js'
import type { World } from './world.js'
import { seedTokenWorld, TOKEN_PERSONAS } from './world.tokens.js'
import type { TokenWorld } from './world.tokens.js'
import { RouteAuditService } from '../../src/security/route-audit.service.js'
import type { RouteManifestEntry } from '../../src/security/route-audit.service.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { purgeOAuth } from '../support/oauth.js'
import { purgeServiceAccounts } from '../support/service-accounts.js'
import { flushTestValkey } from '../support/valkey-test.js'

const UNKNOWN_ID = '00000000-0000-7000-8000-000000000009'

const keyOf = (entry: RouteManifestEntry): string => `${entry.method} ${entry.path}`

describe("matrice des droits de l'API publique et du serveur MCP", () => {
  let context: AccountsContext
  let world: World
  let tokens: TokenWorld
  let manifest: readonly RouteManifestEntry[]

  beforeAll(async () => {
    context = await createAccountsApp()
    world = await seedWorld(context)
    tokens = await seedTokenWorld(context, world)
    manifest = context.app
      .get(RouteAuditService)
      .manifest()
      .filter((entry) => entry.v1 || entry.mcp)
  })

  afterAll(async () => {
    await purgeServiceAccounts(context)
    await purgeOAuth(context)
    await world.cleanup()
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  const paramValue = (name: string, path: string): string => {
    switch (name) {
      case 'project':
        return world.projectA.key
      case 'spaceId':
        return world.spaceS.id
      case 'pageId':
        return /\/(archive|restore)$/.test(path) ? world.pageToArchive.id : world.pageS.id
      case 'key':
        return `${world.projectA.key}-${world.issueA.number}`
      default:
        return UNKNOWN_ID
    }
  }

  const send = async (
    entry: RouteManifestEntry,
    persona: (typeof TOKEN_PERSONAS)[number],
  ): Promise<number> => {
    const path = entry.path.replace(/:([A-Za-z]+)/g, (_match, name: string) =>
      paramValue(name, entry.path),
    )
    // Les limites de débit par adresse comptent toutes les requêtes du fichier : on les remet à zéro.
    const keys = await context.valkey.client.keys('jalon:rl:*')
    if (keys.length > 0) {
      await context.valkey.client.del(...keys)
    }
    const test = request(context.server())
      [entry.method.toLowerCase() as 'get'](path)
      .set('Accept', 'application/json, text/event-stream')
    for (const [name, value] of Object.entries(await tokens.headersOf(persona))) {
      test.set(name, value)
    }

    return (await test.send({})).status
  }

  it('chaque route /api/v1 et /api/mcp du manifeste a sa ligne, et la matrice ne contient aucune autre route', () => {
    expect(Object.keys(V1_MATRIX).sort()).toEqual(manifest.map(keyOf).sort())
  })

  it('chaque ligne couvre tous les profils, avec des statuts HTTP', () => {
    for (const [route, row] of Object.entries(V1_MATRIX)) {
      expect(Object.keys(row.expect).sort(), route).toEqual([...TOKEN_PERSONAS].sort())
    }
  })

  it('le genre et la clé de chaque ligne sont ceux du marqueur de la route', () => {
    for (const entry of manifest) {
      const row = V1_MATRIX[keyOf(entry)]
      expect(row?.kind, keyOf(entry)).toBe(entry.marker?.kind)
      if (entry.marker?.kind === 'permission') {
        expect(row?.key, keyOf(entry)).toBe(entry.marker.key)
      } else {
        expect(row?.key, keyOf(entry)).toBeUndefined()
      }
    }
  })

  it.each(Object.keys(V1_MATRIX).sort())(
    '%s : la réponse attendue de chaque profil',
    async (route) => {
      const entry = manifest.find((candidate) => keyOf(candidate) === route)
      expect(entry, route).toBeDefined()
      const actual = {} as V1Expectation
      for (const persona of TOKEN_PERSONAS) {
        actual[persona] = await send(entry as RouteManifestEntry, persona)
      }

      expect(actual).toEqual(V1_MATRIX[route]?.expect)
    },
  )
})
