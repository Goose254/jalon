import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { send } from '../support/people.js'
import { startWebhookHarness } from '../support/webhooks.js'
import type { WebhookHarness } from '../support/webhooks.js'

const UNKNOWN = '00000000-0000-7000-8000-000000000009'
const PRODUCTION = { requireHttps: true, allowPrivateNetworks: false }

describe('webhooks : destinations autorisées et webhooks du projet', () => {
  let h: WebhookHarness
  let since = new Date()

  beforeAll(async () => {
    h = await startWebhookHarness('WHA')
  })

  afterAll(async () => {
    await h.close()
  })

  beforeEach(() => {
    since = new Date()
  })

  afterEach(async () => {
    await h.clean()
  })

  const destinations = '/api/admin/integrations/webhook-destinations'
  const addHost = (host: string) => send(h.context, h.instanceAdmin, 'post', destinations, { host })
  const webhooks = (): string => `${h.world.base}/webhooks`
  const audit = async (action: string) =>
    h.context.prisma.auditEvent.findMany({
      where: { action, createdAt: { gte: since } },
      orderBy: { createdAt: 'asc' },
    })

  describe('liste des destinations', () => {
    it('ajoute, liste et retire un hôte, avec une trace', async () => {
      const added = await addHost('Hooks.Example.com')

      expect(added.status).toBe(201)
      expect(Object.keys(added.body).sort()).toEqual(['createdAt', 'host', 'id'])
      expect(added.body.host).toBe('hooks.example.com')
      const listed = await send(h.context, h.instanceAdmin, 'get', destinations)
      expect(listed.body.destinations.map((entry: { host: string }) => entry.host)).toEqual([
        'hooks.example.com',
      ])
      const removed = await send(
        h.context,
        h.instanceAdmin,
        'delete',
        `${destinations}/${added.body.id as string}`,
      )
      expect(removed.body).toEqual({ disabledWebhooks: 0 })
      expect((await audit('webhook.destination_added')).length).toBe(1)
      expect((await audit('webhook.destination_removed')).length).toBe(1)
    })

    it('garde un port, une étoile en tête, et retire le port par défaut', async () => {
      const hosts: string[] = []
      for (const host of ['hooks.example.com:8443', '*.example.org', 'example.net:443']) {
        hosts.push((await addHost(host)).body.host as string)
      }

      expect(hosts).toEqual(['hooks.example.com:8443', '*.example.org', 'example.net'])
    })

    it.each([
      ['une adresse complète', 'https://hooks.example.com/x'],
      ['une étoile seule', '*'],
      ['une étoile sur un nom à un seul niveau', '*.com'],
      ['une étoile au milieu', 'a.*.example.com'],
      ['deux étoiles', '*.*.example.com'],
      ['une étoile sur une adresse IP', '*.10.0.0.1'],
      ['un port hors bornes', 'hooks.example.com:70000'],
      ['un espace', 'hooks example.com'],
      ['des identifiants', 'user@hooks.example.com'],
      ['un chemin', 'hooks.example.com/hook'],
    ])('refuse %s', async (_name, host) => {
      const response = await addHost(host)

      expect(response.status).toBe(400)
      expect(response.body.reason).toBe('host_invalid')
    })

    it('refuse un doublon', async () => {
      await addHost('hooks.example.com')
      const again = await addHost('HOOKS.example.com')

      expect(again.status).toBe(409)
      expect(again.body.reason).toBe('destination_exists')
    })

    it('refuse en production les hôtes internes, sauf si la variable les autorise', async () => {
      h.tuning.policy = PRODUCTION
      for (const host of ['localhost', 'app.localhost', '127.0.0.1:8080', '10.0.0.5', '[::1]']) {
        const response = await addHost(host)
        expect(response.body.reason, host).toBe('host_private_network')
      }
      expect((await addHost('hooks.example.com')).status).toBe(201)

      h.tuning.policy = { requireHttps: true, allowPrivateNetworks: true }
      expect((await addHost('10.0.0.5')).status).toBe(201)
    })

    it('un hôte retiré désactive les webhooks qui le visent et le dit', async () => {
      await h.allow()
      await addHost('hooks.example.com')
      const first = await h.hook({ name: 'a' })
      await h.hook({ name: 'b' })
      const other = await h.hook({ name: 'c', url: 'https://hooks.example.com/x' })
      const entry = (
        await send(h.context, h.instanceAdmin, 'get', destinations)
      ).body.destinations.find((item: { host: string }) => item.host === h.receiver.host)

      const removed = await send(
        h.context,
        h.instanceAdmin,
        'delete',
        `${destinations}/${entry.id as string}`,
      )

      expect(removed.body).toEqual({ disabledWebhooks: 2 })
      const listed = (await send(h.context, h.world.admin, 'get', webhooks())).body.webhooks
      const byId = new Map<string, Record<string, unknown>>(
        listed.map((item: { id: string }) => [item.id, item]),
      )
      expect(byId.get(first.id)).toMatchObject({
        enabled: false,
        disabledReason: 'destination_removed',
      })
      expect(byId.get(other.id)).toMatchObject({ enabled: true, disabledReason: null })
      const trace = (await audit('webhook.destination_removed'))[0]
      expect(trace?.data).toMatchObject({ host: h.receiver.host })
      expect((trace?.data as { disabledWebhooks: string[] }).disabledWebhooks).toHaveLength(2)
    })

    it('un hôte inconnu ou mal formé répond 404', async () => {
      for (const id of [UNKNOWN, 'pas-un-identifiant']) {
        expect(
          (await send(h.context, h.instanceAdmin, 'delete', `${destinations}/${id}`)).status,
        ).toBe(404)
      }
    })
  })

  describe('webhooks du projet', () => {
    it('crée un webhook sur un hôte autorisé et rend le secret une seule fois', async () => {
      await h.allow()

      const created = await send(h.context, h.world.admin, 'post', webhooks(), {
        name: 'Intégration',
        url: h.receiver.url('/jalon?token=1'),
        events: ['issue.created', 'issue.created', 'page.updated'],
      })

      expect(created.status).toBe(201)
      expect(Object.keys(created.body).sort()).toEqual([
        'createdAt',
        'disabledAt',
        'disabledReason',
        'enabled',
        'events',
        'id',
        'name',
        'secret',
        'updatedAt',
        'url',
      ])
      expect(created.body).toMatchObject({
        name: 'Intégration',
        enabled: true,
        events: ['issue.created', 'page.updated'],
        disabledReason: null,
      })
      expect(created.body.secret).toMatch(/^whsec_[A-Za-z0-9_-]{43}$/)
      const listed = await send(h.context, h.world.admin, 'get', webhooks())
      expect(listed.text).not.toContain(created.body.secret as string)
      expect(Object.keys(listed.body.webhooks[0]).sort()).not.toContain('secret')
      const stored = await h.context.prisma.webhook.findUniqueOrThrow({
        where: { id: created.body.id },
      })
      expect(stored.secretSealed).not.toContain(created.body.secret as string)
      expect(stored.secretSealed.startsWith('v1.')).toBe(true)
      const audited = JSON.stringify(await audit('webhook.created'))
      expect(audited).toContain('Intégration')
      expect(audited).not.toContain(created.body.secret as string)
    })

    it("refuse un hôte hors de la liste, à la création comme au changement d'adresse", async () => {
      const body = { name: 'x', url: h.receiver.url(), events: ['issue.created'] }

      const refused = await send(h.context, h.world.admin, 'post', webhooks(), body)
      expect(refused.status).toBe(400)
      expect(refused.body.reason).toBe('host_not_allowed')

      await h.allow()
      const created = await h.hook()
      const moved = await send(h.context, h.world.admin, 'patch', `${webhooks()}/${created.id}`, {
        url: 'https://elsewhere.example.com/hook',
      })
      expect(moved.body.reason).toBe('host_not_allowed')
      expect((await send(h.context, h.world.admin, 'get', webhooks())).body.webhooks[0].url).toBe(
        h.receiver.url(),
      )
    })

    it('un port différent de celui de la liste est refusé', async () => {
      await h.allow()
      const port = Number(h.receiver.host.split(':')[1])

      const response = await send(h.context, h.world.admin, 'post', webhooks(), {
        name: 'x',
        url: `http://127.0.0.1:${port + 1}/hook`,
        events: ['issue.created'],
      })

      expect(response.body.reason).toBe('host_not_allowed')
    })

    it.each([
      ['une adresse sans schéma', 'hooks.example.com/x', 'url_invalid'],
      ['un schéma étranger', 'ftp://hooks.example.com/x', 'url_invalid'],
      ['des identifiants', 'https://user:pass@hooks.example.com/x', 'url_invalid'],
      ['un fragment', 'https://hooks.example.com/x#a', 'url_invalid'],
    ])('refuse %s', async (_name, url, reason) => {
      await addHost('hooks.example.com')

      const response = await send(h.context, h.world.admin, 'post', webhooks(), {
        name: 'x',
        url,
        events: ['issue.created'],
      })

      expect(response.status).toBe(400)
      expect(response.body.reason).toBe(reason)
    })

    it('en production, exige https et refuse une adresse interne', async () => {
      await addHost('hooks.example.com')
      h.tuning.policy = PRODUCTION
      const post = (url: string) =>
        send(h.context, h.world.admin, 'post', webhooks(), {
          name: 'x',
          url,
          events: ['issue.created'],
        })

      expect((await post('http://hooks.example.com/x')).body.reason).toBe('url_https_required')
      expect((await post('https://10.0.0.5/x')).body.reason).toBe('url_private_network')
      expect((await post('https://localhost/x')).body.reason).toBe('url_private_network')
      expect((await post('https://hooks.example.com/x')).status).toBe(201)
    })

    it('refuse un corps invalide : événement inconnu, liste vide, champ en trop, nom vide', async () => {
      await h.allow()
      const post = (body: Record<string, unknown>) =>
        send(h.context, h.world.admin, 'post', webhooks(), {
          name: 'x',
          url: h.receiver.url(),
          events: ['issue.created'],
          ...body,
        })

      expect((await post({ events: ['issue.exploded'] })).status).toBe(400)
      expect((await post({ events: [] })).status).toBe(400)
      expect((await post({ secret: 'mine' })).status).toBe(400)
      expect((await post({ name: '  ' })).status).toBe(400)
    })

    it("modifie le nom, les événements et l'état, et réactive en effaçant le motif", async () => {
      await h.allow()
      const { id } = await h.hook()
      const url = `${webhooks()}/${id}`

      const edited = await send(h.context, h.world.admin, 'patch', url, {
        name: 'Renommé',
        events: ['issue.deleted'],
        enabled: false,
      })
      expect(edited.body).toMatchObject({
        name: 'Renommé',
        events: ['issue.deleted'],
        enabled: false,
      })
      expect(edited.body.secret).toBeUndefined()
      await h.context.prisma.webhook.update({
        where: { id },
        data: { disabledReason: 'consecutive_failures', consecutiveFailures: 20 },
      })

      const again = await send(h.context, h.world.admin, 'patch', url, { enabled: true })
      expect(again.body).toMatchObject({ enabled: true, disabledReason: null, disabledAt: null })
      expect(
        (await h.context.prisma.webhook.findUniqueOrThrow({ where: { id } })).consecutiveFailures,
      ).toBe(0)
      expect((await send(h.context, h.world.admin, 'patch', url, {})).status).toBe(400)
      expect((await audit('webhook.updated')).length).toBe(2)
    })

    it("réactiver un webhook dont l'hôte n'est plus autorisé est refusé", async () => {
      await h.allow()
      const { id } = await h.hook()
      await send(h.context, h.world.admin, 'patch', `${webhooks()}/${id}`, { enabled: false })
      await h.context.prisma.webhookDestination.deleteMany({})

      const response = await send(h.context, h.world.admin, 'patch', `${webhooks()}/${id}`, {
        enabled: true,
      })

      expect(response.body.reason).toBe('host_not_allowed')
    })

    it("la rotation rend un nouveau secret une seule fois, et l'ancien est remplacé", async () => {
      await h.allow()
      const created = await h.hook()
      const before = await h.context.prisma.webhook.findUniqueOrThrow({ where: { id: created.id } })

      const rotated = await send(
        h.context,
        h.world.admin,
        'post',
        `${webhooks()}/${created.id}/rotate-secret`,
      )

      expect(rotated.status).toBe(200)
      expect(rotated.body.secret).toMatch(/^whsec_/)
      expect(rotated.body.secret).not.toBe(created.secret)
      const after = await h.context.prisma.webhook.findUniqueOrThrow({ where: { id: created.id } })
      expect(after.secretSealed).not.toBe(before.secretSealed)
      const listed = await send(h.context, h.world.admin, 'get', webhooks())
      expect(listed.text).not.toContain(rotated.body.secret as string)
      expect(JSON.stringify(await audit('webhook.secret_rotated'))).not.toContain(
        rotated.body.secret as string,
      )
    })

    it('supprime un webhook et ses livraisons, avec une trace', async () => {
      await h.allow()
      const { id } = await h.hook()
      await send(h.context, h.world.admin, 'post', `${webhooks()}/${id}/test`)

      const removed = await send(h.context, h.world.admin, 'delete', `${webhooks()}/${id}`)

      expect(removed.status).toBe(204)
      expect(await h.rows(id)).toEqual([])
      expect((await audit('webhook.deleted')).length).toBe(1)
      expect((await send(h.context, h.world.admin, 'delete', `${webhooks()}/${id}`)).status).toBe(
        404,
      )
    })

    it('limite le nombre de webhooks du projet', async () => {
      await h.allow()
      for (let n = 0; n < 20; n += 1) {
        await h.hook({ name: `h${n}` })
      }

      const response = await send(h.context, h.world.admin, 'post', webhooks(), {
        name: 'de trop',
        url: h.receiver.url(),
        events: ['issue.created'],
      })

      expect(response.status).toBe(409)
      expect(response.body.reason).toBe('webhook_limit')
    })

    it("un webhook d'un autre projet ne se lit ni ne se change par ce projet", async () => {
      await h.allow()
      const other = await h.otherProject('WHB')
      const foreign = await send(h.context, other.admin, 'post', `${other.base}/webhooks`, {
        name: 'autre',
        url: h.receiver.url(),
        events: ['issue.created'],
      })
      expect(foreign.status).toBe(201)
      const id = foreign.body.id as string

      for (const [method, path] of [
        ['patch', id],
        ['delete', id],
        ['post', `${id}/rotate-secret`],
        ['post', `${id}/test`],
        ['get', `${id}/deliveries`],
        ['post', `${id}/deliveries/${UNKNOWN}/replay`],
      ] as const) {
        const response = await send(
          h.context,
          h.world.admin,
          method,
          `${webhooks()}/${path}`,
          method === 'patch' ? { name: 'x' } : undefined,
        )
        expect(response.status, `${method} ${path}`).toBe(404)
      }
    })
  })
})
