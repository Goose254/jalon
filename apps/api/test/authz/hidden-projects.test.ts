import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { seedWorld } from './world.js'
import type { World } from './world.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { call } from '../support/admin.js'
import { flushTestValkey } from '../support/valkey-test.js'

const NOT_FOUND = { statusCode: 404, message: 'Introuvable.' }
const FORBIDDEN = { statusCode: 403, message: 'Accès refusé.' }
const UNKNOWN = '00000000-0000-7000-8000-000000000009'

describe('évaluation des droits : existence des projets', () => {
  let context: AccountsContext
  let world: World
  const project = (id: string, suffix = ''): string => `/api/projects/${id}${suffix}`

  beforeAll(async () => {
    context = await createAccountsApp()
    world = await seedWorld(context)
  })

  afterAll(async () => {
    await world.cleanup()
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe("l'existence d'un projet reste cachée", () => {
    it('un projet illisible, inconnu ou mal formé répond le même 404, pour toute route', async () => {
      const callers = [
        'noGrant',
        'adminB',
        'instanceAdmin',
        'projectCreator',
        'customAuditor',
      ] as const
      const targets = [
        world.projectA.id,
        UNKNOWN,
        'pas-un-identifiant',
        world.projectA.id.toUpperCase(),
      ]
      const routes = [
        ['get', ''],
        ['patch', ''],
        ['post', '/archive'],
        ['post', '/restore'],
        ['get', '/members'],
        ['post', '/members'],
        ['patch', `/members/${UNKNOWN}`],
        ['delete', `/members/${UNKNOWN}`],
        ['get', '/roles'],
      ] as const

      for (const persona of callers) {
        const cookie = await world.cookieOf(persona)
        for (const target of targets) {
          for (const [method, suffix] of routes) {
            const response = await call(context, method, project(target, suffix), cookie)
            expect(response.status, `${persona} ${method} ${target}${suffix}`).toBe(404)
            expect(response.body).toEqual(NOT_FOUND)
          }
        }
      }
    })

    it('un lecteur reçoit 403 (et non 404) pour une clé qui lui manque, et 404 pour un autre projet', async () => {
      const viewer = await world.cookieOf('viewerA')

      const missing = await call(context, 'patch', project(world.projectA.id), viewer)
      const members = await call(context, 'post', project(world.projectA.id, '/members'), viewer)
      const other = await call(context, 'get', project(world.projectB.id), viewer)

      expect([missing.status, members.status, other.status]).toEqual([403, 403, 404])
      expect(missing.body).toEqual(FORBIDDEN)
      expect(other.body).toEqual(NOT_FOUND)
    })

    it("un administrateur d'instance ne lit pas un projet qu'il ne s'est pas accordé", async () => {
      const response = await call(
        context,
        'get',
        project(world.projectA.id),
        await world.cookieOf('instanceAdmin'),
      )

      expect(response.status).toBe(404)
    })

    it("un administrateur d'un autre projet n'obtient aucune réponse qui trahit le projet, y compris à l'écriture", async () => {
      const cookie = await world.cookieOf('adminB')

      const archive = await call(context, 'post', project(world.projectA.id, '/archive'), cookie)
      const unknown = await call(context, 'post', project(UNKNOWN, '/archive'), cookie)

      expect(archive.status).toBe(404)
      expect(archive.body).toEqual(unknown.body)
      expect(
        (await context.prisma.project.findUniqueOrThrow({ where: { id: world.projectA.id } }))
          .archivedAt,
      ).toBeNull()
    })

    it('la liste ne contient que les projets lisibles, sans indice des autres', async () => {
      const own = async (persona: 'noGrant' | 'adminB' | 'instanceAdmin' | 'groupMemberA') => {
        const response = await call(context, 'get', '/api/projects', await world.cookieOf(persona))

        return {
          status: response.status,
          keys: response.body.projects.map((row: { key: string }) => row.key),
          text: JSON.stringify(response.body),
        }
      }

      const none = await own('noGrant')
      const admin = await own('instanceAdmin')
      const b = await own('adminB')
      const viaGroup = await own('groupMemberA')

      expect(none).toMatchObject({ status: 200, keys: [] })
      expect(admin.keys).toEqual([])
      expect(b.keys).toEqual(['MXB'])
      expect(b.text).not.toContain('MXA')
      expect(viaGroup.keys).toEqual(['MXA'])
      expect(Object.keys(JSON.parse(none.text))).toEqual(['projects'])
    })
  })
})
