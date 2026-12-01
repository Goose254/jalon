import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { MATRIX } from './matrix.js'
import type { Expectation } from './matrix.js'
import { PERSONAS, seedWorld } from './world.js'
import type { Persona, World } from './world.js'
import { RouteAuditService } from '../../src/security/route-audit.service.js'
import type { RouteManifestEntry } from '../../src/security/route-audit.service.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { TEST_APP_ORIGIN } from '../support/test-env.js'
import { flushTestValkey } from '../support/valkey-test.js'

const UNKNOWN_ID = '00000000-0000-7000-8000-000000000009'

/** Valeurs bien formées pour les paramètres des routes ; `projectId` désigne le projet A du monde, `number` son ticket, `spaceId` et `pageId` l'espace S et ses pages. */
const paramValue = (name: string, world: World, method: string, path: string): string => {
  switch (name) {
    case 'projectId':
      return world.projectA.id
    case 'spaceId':
      return world.spaceS.id
    case 'pageId':
      // L'archivage et la restauration visent la page que la matrice archive puis restaure.
      return /\/(archive|restore)$/.test(path) ? world.pageToArchive.id : world.pageS.id
    case 'kind':
      return 'view'
    case 'key':
      return `MXA-${world.issueA.number}`
    case 'number':
      // Une suppression viserait le ticket de référence que les autres lignes lisent : elle vise un numéro absent.
      return method === 'DELETE' ? '999999' : String(world.issueA.number)
    case 'ref':
      return 'a'.repeat(64)
    case 'token':
      return 'b'.repeat(43)
    default:
      return UNKNOWN_ID
  }
}

const keyOf = (entry: RouteManifestEntry): string => `${entry.method} ${entry.path}`

describe('matrice des droits', () => {
  let context: AccountsContext
  let world: World
  let manifest: readonly RouteManifestEntry[]

  beforeAll(async () => {
    context = await createAccountsApp()
    world = await seedWorld(context)
    // Les routes de l'API publique et du serveur MCP n'ont pas de session : leur matrice, avec ses profils à jeton, est matrix-v1.test.ts.
    manifest = context.app
      .get(RouteAuditService)
      .manifest()
      .filter((entry) => !entry.v1 && !entry.mcp)
  })

  afterAll(async () => {
    await world.cleanup()
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  /** Les limites de débit par adresse comptent toutes les requêtes du fichier : on les remet à zéro. */
  const resetRateLimits = async (): Promise<void> => {
    const keys = await context.valkey.client.keys('jalon:rl:*')
    if (keys.length > 0) {
      await context.valkey.client.del(...keys)
    }
  }

  const send = async (entry: RouteManifestEntry, persona: Persona): Promise<number> => {
    const path = entry.path.replace(/:([A-Za-z]+)/g, (_match, name: string) =>
      paramValue(name, world, entry.method, entry.path),
    )
    const test = request(context.server())
      [entry.method.toLowerCase() as 'get'](path)
      .set('X-Jalon-CSRF', '1')
      .set('Origin', TEST_APP_ORIGIN)
    const cookie = await world.cookieOf(persona)
    await resetRateLimits()
    const response = await (cookie === undefined ? test : test.set('Cookie', cookie)).send({})

    return response.status
  }

  it('chaque route du manifeste a sa ligne, et la matrice ne contient aucune autre route', () => {
    const real = manifest.map(keyOf).sort()
    const declared = Object.keys(MATRIX).sort()

    expect(declared).toEqual(real)
    expect(new Set(real).size).toBe(real.length)
  })

  it('chaque ligne couvre tous les profils, avec des statuts HTTP', () => {
    for (const [route, row] of Object.entries(MATRIX)) {
      expect(Object.keys(row.expect).sort(), route).toEqual([...PERSONAS].sort())
      for (const status of Object.values(row.expect)) {
        expect(status, route).toBeGreaterThanOrEqual(200)
        expect(status, route).toBeLessThan(600)
      }
    }
  })

  it('le genre et la clé de chaque ligne sont ceux du marqueur de la route', () => {
    for (const entry of manifest) {
      const row = MATRIX[keyOf(entry)]
      expect(row?.kind, keyOf(entry)).toBe(entry.marker?.kind)
      if (entry.marker?.kind === 'permission') {
        expect(row?.key, keyOf(entry)).toBe(entry.marker.key)
      } else {
        expect(row?.key, keyOf(entry)).toBeUndefined()
      }
    }
  })

  it("le paramètre de projet d'une clé de projet figure dans le chemin de la route", () => {
    for (const entry of manifest) {
      if (entry.marker?.kind === 'permission' && entry.marker.options.project !== undefined) {
        const name = entry.marker.options.project.replace('params.', '')
        expect(entry.path, keyOf(entry)).toContain(`:${name}`)
      }
    }
  })

  it("le paramètre d'espace ou de page d'une clé d'espace ou de page figure dans le chemin de la route", () => {
    for (const entry of manifest) {
      if (entry.marker?.kind === 'permission') {
        for (const source of [entry.marker.options.space, entry.marker.options.page]) {
          if (source !== undefined) {
            expect(entry.path, keyOf(entry)).toContain(`:${source.replace('params.', '')}`)
          }
        }
      }
    }
  })

  it.each(Object.keys(MATRIX).sort())(
    '%s : la réponse attendue de chaque profil',
    async (route) => {
      const entry = manifest.find((candidate) => keyOf(candidate) === route)
      expect(entry, route).toBeDefined()
      const actual = {} as Expectation
      for (const persona of PERSONAS) {
        actual[persona] = await send(entry as RouteManifestEntry, persona)
      }

      expect(actual).toEqual(MATRIX[route]?.expect)
    },
  )
})
