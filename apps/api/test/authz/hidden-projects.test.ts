import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { seedWorld } from './world.js'
import type { World } from './world.js'
import { AuthzService } from '../../src/authz/authz.service.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { call } from '../support/admin.js'
import { grantRole } from '../support/authz.js'
import { person } from '../support/people.js'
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
        ['get', '/people'],
        ['get', '/issues'],
        ['post', '/issues'],
        ['get', '/issues/1'],
        ['patch', '/issues/1'],
        ['delete', '/issues/1'],
        ['post', '/issues/bulk'],
        ['post', '/issues/bulk/archive-done'],
        ['post', '/issues/1/archive'],
        ['post', '/issues/1/restore'],
        ['post', '/issues/1/clone'],
        ['post', '/issues/1/move'],
        ['post', '/issues/1/move/preview'],
        ['get', '/exports/issues'],
        ['get', '/calendar'],
        ['get', '/calendar/export'],
        ['get', '/issues/1/transitions'],
        ['post', '/issues/1/transitions'],
        ['get', '/issues/1/history'],
        ['get', '/issues/1/comments'],
        ['post', '/issues/1/comments'],
        ['patch', `/issues/1/comments/${UNKNOWN}`],
        ['delete', `/issues/1/comments/${UNKNOWN}`],
        ['get', '/issues/1/attachments'],
        ['post', '/issues/1/attachments'],
        ['get', `/issues/1/attachments/${UNKNOWN}/content`],
        ['delete', `/issues/1/attachments/${UNKNOWN}`],
        ['get', '/issues/1/links'],
        ['post', '/issues/1/links'],
        ['delete', `/issues/1/links/${UNKNOWN}`],
        ['get', '/issues/1/mentioned-in'],
        ['get', '/issues/1/references'],
        ['get', '/issues/1/watchers'],
        ['post', '/issues/1/watchers'],
        ['delete', `/issues/1/watchers/${UNKNOWN}`],
        ['get', '/workflow'],
        ['post', '/workflow/statuses'],
        ['put', '/workflow/auto-archive'],
        ['patch', `/workflow/statuses/${UNKNOWN}`],
        ['delete', `/workflow/statuses/${UNKNOWN}`],
        ['post', '/workflow/transitions'],
        ['patch', `/workflow/transitions/${UNKNOWN}`],
        ['delete', `/workflow/transitions/${UNKNOWN}`],
        ['post', '/workflow/types'],
        ['patch', `/workflow/types/${UNKNOWN}`],
        ['delete', `/workflow/types/${UNKNOWN}`],
        ['get', '/fields'],
        ['post', '/fields'],
        ['put', '/fields/order'],
        ['patch', `/fields/${UNKNOWN}`],
        ['post', `/fields/${UNKNOWN}/archive`],
        ['post', `/fields/${UNKNOWN}/restore`],
        ['delete', `/fields/${UNKNOWN}`],
        ['post', `/fields/${UNKNOWN}/options`],
        ['put', `/fields/${UNKNOWN}/options/order`],
        ['patch', `/fields/${UNKNOWN}/options/${UNKNOWN}`],
        ['post', `/fields/${UNKNOWN}/options/${UNKNOWN}/archive`],
        ['post', `/fields/${UNKNOWN}/options/${UNKNOWN}/restore`],
        ['delete', `/fields/${UNKNOWN}/options/${UNKNOWN}`],
        ['post', '/issues/rank'],
        ['get', '/backlog'],
        ['get', '/board'],
        ['post', '/board/move'],
        ['get', '/sprints'],
        ['post', '/sprints'],
        ['put', '/sprints/enabled'],
        ['put', '/sprints/order'],
        ['patch', `/sprints/${UNKNOWN}`],
        ['delete', `/sprints/${UNKNOWN}`],
        ['post', `/sprints/${UNKNOWN}/issues`],
        ['post', `/sprints/${UNKNOWN}/issues/remove`],
        ['post', `/sprints/${UNKNOWN}/start`],
        ['post', `/sprints/${UNKNOWN}/complete`],
        ['get', `/sprints/${UNKNOWN}/report`],
        ['get', '/versions'],
        ['post', '/versions'],
        ['patch', `/versions/${UNKNOWN}`],
        ['post', `/versions/${UNKNOWN}/release`],
        ['post', `/versions/${UNKNOWN}/archive`],
        ['delete', `/versions/${UNKNOWN}`],
        ['get', `/versions/${UNKNOWN}/issues`],
        ['get', `/versions/${UNKNOWN}/summary`],
        ['get', '/epics'],
        ['get', '/roadmap'],
        ['get', '/activity'],
        ['get', '/reports'],
        ['get', '/reports/burndown'],
        ['get', '/reports/velocity'],
        ['get', '/reports/cumulative-flow'],
        ['get', '/reports/cycle-time'],
        ['get', `/reports/versions/${UNKNOWN}`],
        ['get', '/overview'],
        ['put', '/workflow/wip-blocking'],
        ['get', '/gitlab/connections'],
        ['get', '/gitlab/links'],
        ['post', '/gitlab/links'],
        ['patch', `/gitlab/links/${UNKNOWN}`],
        ['delete', `/gitlab/links/${UNKNOWN}`],
        ['get', `/gitlab/links/${UNKNOWN}/health`],
        ['post', `/gitlab/links/${UNKNOWN}/register-webhook`],
        ['post', `/gitlab/links/${UNKNOWN}/reconcile`],
        ['get', '/gitlab/events/dead'],
        ['post', `/gitlab/events/${UNKNOWN}/replay`],
        ['get', '/gitlab/automations'],
        ['post', '/gitlab/automations'],
        ['patch', `/gitlab/automations/${UNKNOWN}`],
        ['delete', `/gitlab/automations/${UNKNOWN}`],
        ['get', '/issues/1/development'],
        ['post', '/issues/1/development/branches'],
        ['post', '/issues/1/development/merge-requests'],
        ['get', '/webhooks'],
        ['post', '/webhooks'],
        ['patch', `/webhooks/${UNKNOWN}`],
        ['delete', `/webhooks/${UNKNOWN}`],
        ['post', `/webhooks/${UNKNOWN}/rotate-secret`],
        ['post', `/webhooks/${UNKNOWN}/test`],
        ['get', `/webhooks/${UNKNOWN}/deliveries`],
        ['post', `/webhooks/${UNKNOWN}/deliveries/${UNKNOWN}/replay`],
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
    }, 60_000)

    it("une clé de ticket illisible, d'un projet inconnu ou d'un numéro absent répond le même 404", async () => {
      const keys = [
        `MXA-${world.issueA.number}`,
        'MXA-999999',
        'ZZZ-1',
        'mxa-1',
        'MXA-0',
        'pas-une-cle',
      ]
      for (const persona of ['noGrant', 'adminB', 'instanceAdmin', 'customAuditor'] as const) {
        const cookie = await world.cookieOf(persona)
        for (const key of keys) {
          const response = await call(context, 'get', `/api/issues/${key}`, cookie)
          expect(response.status, `${persona} ${key}`).toBe(404)
          expect(response.body).toEqual(NOT_FOUND)
        }
      }
    })

    it('un lecteur du projet distingue seulement un numéro absent : 404 simple, et le ticket existant se lit', async () => {
      const cookie = await world.cookieOf('viewerA')

      const found = await call(context, 'get', `/api/issues/MXA-${world.issueA.number}`, cookie)
      const missing = await call(context, 'get', '/api/issues/MXA-999999', cookie)
      const byNumber = await call(
        context,
        'get',
        project(world.projectA.id, `/issues/${world.issueA.number}`),
        cookie,
      )

      expect([found.status, missing.status, byNumber.status]).toEqual([200, 404, 200])
      expect(found.body).toMatchObject({ key: 'MXA-1', projectId: world.projectA.id })
      expect(missing.body).toEqual(NOT_FOUND)
    })

    it("un ticket d'un projet illisible n'apparaît dans aucune liste ni aucun historique", async () => {
      const cookie = await world.cookieOf('adminB')

      const list = await call(context, 'get', project(world.projectA.id, '/issues'), cookie)
      const history = await call(
        context,
        'get',
        project(world.projectA.id, `/issues/${world.issueA.number}/history`),
        cookie,
      )

      expect([list.status, history.status]).toEqual([404, 404])
      expect(JSON.stringify([list.body, history.body])).not.toContain('Ticket de la matrice')
    })

    it("l'accueil, le flux d'activité et les consultations récentes ne listent ni ne comptent un projet illisible", async () => {
      const { prisma } = context
      const issueId = world.issueA.id
      try {
        for (const persona of ['adminB', 'instanceAdmin', 'noGrant'] as const) {
          const userId = world.userIds[persona]
          // Le ticket du projet A leur est assigné, suivi et consulté : rien ne doit en transparaître.
          await prisma.issue.update({ where: { id: issueId }, data: { assigneeId: userId } })
          await prisma.issueWatcher.upsert({
            where: { issueId_userId: { issueId, userId } },
            create: { issueId, userId },
            update: {},
          })
          await prisma.recentView.upsert({
            where: { userId_kind_targetId: { userId, kind: 'issue', targetId: issueId } },
            create: { userId, kind: 'issue', targetId: issueId },
            update: {},
          })
          const cookie = await world.cookieOf(persona)

          const home = await call(context, 'get', '/api/home', cookie)
          const activity = await call(context, 'get', '/api/activity?limit=100', cookie)
          const recents = await call(context, 'get', '/api/recents', cookie)
          const record = await call(context, 'post', '/api/recents', cookie).send({
            kind: 'issue',
            id: issueId,
          })
          const unknown = await call(context, 'post', '/api/recents', cookie).send({
            kind: 'issue',
            id: UNKNOWN,
          })

          expect(home.status, persona).toBe(200)
          expect(home.body.assigned, persona).toEqual({ total: 0, issues: [] })
          expect(home.body.watched, persona).toEqual({ total: 0, issues: [] })
          expect(home.body.recents, persona).toEqual([])
          expect(recents.body, persona).toEqual({ items: [] })
          expect(JSON.stringify([home.body, activity.body, recents.body]), persona).not.toMatch(
            /MXA|Ticket de la matrice|Projet A/,
          )
          expect([record.status, record.body], persona).toEqual([unknown.status, unknown.body])
          expect(record.status).toBe(404)
        }
      } finally {
        await prisma.issue.update({ where: { id: issueId }, data: { assigneeId: null } })
        await prisma.issueWatcher.deleteMany({
          where: { issueId, userId: { in: Object.values(world.userIds) } },
        })
        await prisma.recentView.deleteMany({ where: { targetId: issueId } })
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
  describe('liste, recherche, filtres et notifications ne trahissent pas un projet illisible', () => {
    const SEARCH_TERMS = ['matrice', 'MXA-1', 'mxa-1']

    it('la liste sur tous les projets, la recherche et les filtres ne servent rien du projet A à qui ne le lit pas', async () => {
      for (const persona of ['noGrant', 'adminB', 'instanceAdmin', 'customAuditor'] as const) {
        const cookie = await world.cookieOf(persona)
        const listed = await call(context, 'get', '/api/issues', cookie)
        const asked = await call(context, 'get', `/api/issues?project=${world.projectA.id}`, cookie)
        const unknown = await call(context, 'get', `/api/issues?project=${UNKNOWN}`, cookie)

        expect([listed.status, asked.status], persona).toEqual([200, 200])
        expect(asked.body, persona).toEqual(unknown.body)
        expect(JSON.stringify([listed.body, asked.body]), persona).not.toMatch(/MXA|matrice/)
        for (const term of SEARCH_TERMS) {
          for (const suffix of ['', `&project=${world.projectA.id}`]) {
            const found = await call(context, 'get', `/api/search?q=${term}${suffix}`, cookie)
            expect(found.status, `${persona} ${term}`).toBe(200)
            expect(found.body, `${persona} ${term}`).toEqual({ results: [] })
          }
        }
      }
    })

    it('un lecteur du projet A les trouve par les mêmes routes', async () => {
      const cookie = await world.cookieOf('viewerA')

      const listed = await call(context, 'get', '/api/issues', cookie)
      const found = await call(context, 'get', '/api/search?q=matrice', cookie)
      const byKey = await call(context, 'get', '/api/search?q=MXA-1', cookie)

      expect(listed.body.issues.map((row: { key: string }) => row.key)).toEqual(['MXA-1'])
      expect(found.body.results.map((row: { key: string }) => row.key)).toEqual(['MXA-1'])
      expect(byKey.body.results.map((row: { key: string }) => row.key)).toEqual(['MXA-1'])
    })

    it('un filtre enregistré sur le projet A répond comme sur un projet inconnu, et ne se crée pas', async () => {
      const cookie = await world.cookieOf('adminB')
      const body = { name: 'Espion', query: {} }

      const hidden = await call(context, 'post', '/api/filters', cookie).send({
        ...body,
        projectId: world.projectA.id,
      })
      const unknown = await call(context, 'post', '/api/filters', cookie).send({
        ...body,
        projectId: UNKNOWN,
      })

      expect([hidden.status, unknown.status]).toEqual([404, 404])
      expect(hidden.body).toEqual(unknown.body)
    })

    it("un compte qui perd l'accès après coup ne reçoit plus ni ticket, ni résultat, ni filtre, ni notification", async () => {
      const lost = await person(context, 'lost@matrix.example.test')
      await grantRole(
        context.prisma,
        { type: 'user', id: lost.id },
        'project-member',
        world.projectA.id,
      )
      const asReader = await call(context, 'get', '/api/search?q=matrice', lost.cookie)
      expect(asReader.body.results).toHaveLength(1)
      const filter = await call(context, 'post', '/api/filters', lost.cookie).send({
        name: 'Avant',
        projectId: world.projectA.id,
        query: { priority: ['high'] },
      })
      expect(filter.status).toBe(201)
      await context.prisma.notification.create({
        data: { recipientId: lost.id, kind: 'comment', issueId: world.issueA.id },
      })
      expect(
        (await call(context, 'get', '/api/notifications/unread-count', lost.cookie)).body,
      ).toEqual({ count: 1 })

      await context.prisma.roleBinding.deleteMany({ where: { principalId: lost.id } })
      await context.app.get(AuthzService).bumpVersion()

      const responses = await Promise.all([
        call(context, 'get', '/api/issues', lost.cookie),
        call(context, 'get', '/api/search?q=matrice', lost.cookie),
        call(context, 'get', '/api/filters', lost.cookie),
        call(context, 'get', '/api/notifications', lost.cookie),
        call(context, 'get', '/api/notifications/unread-count', lost.cookie),
      ])
      expect(responses.map((response) => response.status)).toEqual([200, 200, 200, 200, 200])
      expect(responses[0]?.body).toEqual({ issues: [], nextCursor: null })
      expect(responses[1]?.body).toEqual({ results: [] })
      expect(responses[2]?.body).toEqual({ filters: [] })
      expect(responses[3]?.body).toEqual({ notifications: [], nextCursor: null })
      expect(responses[4]?.body).toEqual({ count: 0 })
      expect(JSON.stringify(responses.map((response) => response.body))).not.toMatch(
        /MXA|matrice|Avant/,
      )
    })
  })
})
