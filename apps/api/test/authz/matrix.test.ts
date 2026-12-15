import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { GUEST_SURFACE } from './matrix.guests.js'
import { MATRIX } from './matrix.js'
import type { Expectation } from './matrix.js'
import { PERSONAS, seedWorld } from './world.js'
import type { Persona, World } from './world.js'
import { GUEST_ONLY_REASON } from '../../src/security/guest-only.exception.js'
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
    case 'shareId':
      // Sur la surface invitée, le partage de l'invité du monde ; ailleurs, un partage inconnu.
      return path.startsWith('/api/guest/tickets')
        ? world.guestShares.ticket
        : path.startsWith('/api/guest/pages')
          ? world.guestShares.page
          : UNKNOWN_ID
    default:
      return UNKNOWN_ID
  }
}

const keyOf = (entry: RouteManifestEntry): string => `${entry.method} ${entry.path}`

/**
 * Les routes où la garde refuse l'invité avec le motif `guest_only` : toutes les routes de session hors de sa surface.
 * Les seules exceptions sont les routes ouvertes (`@Public`) et internes (`@Internal`) : la garde n'y lit aucune
 * session et l'invité y reçoit la réponse de l'anonyme ; un test le vérifie route par route.
 */
const guestRefusedByGuard = (entry: RouteManifestEntry): boolean =>
  (entry.marker?.kind === 'authenticated' || entry.marker?.kind === 'permission') &&
  entry.guestSurface === null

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

  /** Le statut et le motif de refus (`reason`) de la réponse, quand le corps en porte un. */
  const send = async (
    entry: RouteManifestEntry,
    persona: Persona,
  ): Promise<{ status: number; reason: unknown }> => {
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
    const body: unknown = response.body

    return {
      status: response.status,
      reason:
        typeof body === 'object' && body !== null
          ? (body as { reason?: unknown }).reason
          : undefined,
    }
  }

  it('chaque route du manifeste a sa ligne, et la matrice ne contient aucune autre route', () => {
    const real = manifest.map(keyOf).sort()
    const declared = Object.keys(MATRIX).sort()

    expect(declared).toEqual(real)
    expect(new Set(real).size).toBe(real.length)
  })

  it("les seules routes de session ouvertes à l'invité sont exactement celles marquées @GuestAllowed", () => {
    const marked = manifest
      .filter((entry) => entry.guestSurface !== null)
      .map(keyOf)
      .sort()

    expect(Object.keys(GUEST_SURFACE).sort()).toEqual(marked)
    for (const [route, row] of Object.entries(MATRIX)) {
      if (row.kind === 'authenticated' || row.kind === 'permission') {
        expect(row.expect.guest, route).toBe(GUEST_SURFACE[route] ?? 403)
      }
    }
  })

  it("hors de sa surface, l'invité n'atteint que les routes ouvertes et internes, où sa session n'est pas lue", () => {
    const reached = manifest
      .filter((entry) => entry.guestSurface === null && !guestRefusedByGuard(entry))
      .map((entry) => entry.marker?.kind)

    expect(new Set(reached)).toEqual(new Set(['public', 'internal']))
    expect(reached.length).toBe(
      manifest.filter(
        (entry) => entry.marker?.kind === 'public' || entry.marker?.kind === 'internal',
      ).length,
    )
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
      let guestReason: unknown
      for (const persona of PERSONAS) {
        const answer = await send(entry as RouteManifestEntry, persona)
        actual[persona] = answer.status
        if (persona === 'guest') {
          guestReason = answer.reason
        }
      }

      expect(actual).toEqual(MATRIX[route]?.expect)
      // Hors de sa surface, l'invité est refusé par la garde elle-même : un 4xx venu du traitement ne suffit pas.
      if (guestRefusedByGuard(entry as RouteManifestEntry)) {
        expect(guestReason, route).toBe(GUEST_ONLY_REASON)
      }
    },
  )
})
