import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { IssueTransitionService } from '../../src/issues/issue-transition.service.js'
import { PAGE_UPDATE_WINDOW_MS } from '../../src/webhooks/webhook-events.service.js'
import { newPage, newSpace, restrict, user } from '../support/documents.js'
import { send } from '../support/people.js'
import {
  SA_NAME_PREFIX,
  grantToServiceAccount,
  issueToken,
  purgeServiceAccounts,
  seedServiceAccount,
  v1,
} from '../support/service-accounts.js'
import { createIssue } from '../support/tickets.js'
import { signatureMatches } from '../support/webhook-receiver.js'
import { startWebhookHarness } from '../support/webhooks.js'
import type { WebhookHarness } from '../support/webhooks.js'

type Received = {
  headers: Record<string, string | string[] | undefined>
  raw: string
  // Charge lue telle que reçue : sa forme est ce que les tests vérifient.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body: Record<string, any>
}

const PAYLOAD_KEYS = ['actor', 'data', 'event', 'id', 'occurredAt', 'project']
const ISSUE_KEYS = ['assignee', 'id', 'key', 'number', 'priority', 'status', 'title', 'type']
const doc = (text: string) => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
})

describe('webhooks : événements émis par les routes', () => {
  let h: WebhookHarness
  let secret: string
  let hookId: string

  beforeAll(async () => {
    h = await startWebhookHarness('WHE')
  })

  afterAll(async () => {
    await h.close()
  })

  afterEach(async () => {
    await h.clean()
  })

  /** Un webhook sur tous les événements du projet, prêt à recevoir. */
  const arrange = async (): Promise<void> => {
    await h.allow()
    const created = await h.hook()
    secret = created.secret
    hookId = created.id
  }

  /** Envoie les livraisons prêtes et rend ce que le récepteur a reçu, la signature vérifiée. */
  const received = async (now?: Date): Promise<Received[]> => {
    await h.worker.drain(100, now)

    return h.receiver.requests.map((request) => {
      const headers = request.headers
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const body = JSON.parse(request.body) as Record<string, any>
      expect(
        signatureMatches(
          secret,
          String(headers['jalon-timestamp']),
          request.body,
          String(headers['jalon-signature']),
        ),
      ).toBe(true)
      expect(headers['jalon-delivery']).toBe(body['id'])
      expect(headers['jalon-event']).toBe(body['event'])
      expect(headers['jalon-webhook-version']).toBe('1')
      expect(headers['content-type']).toBe('application/json')
      expect(String(headers['user-agent'])).toMatch(/^Jalon-Webhooks\/\S+$/)
      expect(Math.abs(Number(headers['jalon-timestamp']) - Date.now() / 1000)).toBeLessThan(30)

      return { headers, raw: request.body, body }
    })
  }

  const kb = async (): Promise<string> =>
    (await h.context.prisma.space.findUniqueOrThrow({ where: { projectId: h.world.projectId } })).id

  const expectBase = (message: Received, event: string): void => {
    expect(Object.keys(message.body).sort()).toEqual(PAYLOAD_KEYS)
    expect(message.body['event']).toBe(event)
    expect(message.body['project']).toEqual({ id: h.world.projectId, key: 'WHE' })
    expect(new Date(message.body['occurredAt']).toISOString()).toBe(message.body['occurredAt'])
  }

  describe('tickets', () => {
    it("issue.created par un jeton : l'auteur est un compte de service", async () => {
      await arrange()
      const accountId = await seedServiceAccount(h.context, h.instanceAdmin.id, 'webhooks')
      await grantToServiceAccount(h.context, accountId, 'project-member', {
        projectId: h.world.projectId,
      })
      const token = await issueToken(h.context, h.instanceAdmin.id, accountId)

      const created = await v1(h.context, 'post', '/projects/WHE/tickets', token.token).send({
        typeId: h.world.types['Tâche'],
        title: 'Créé par une application',
      })
      expect(created.status).toBe(201)

      const [message, ...rest] = await received()
      expect(rest).toEqual([])
      expectBase(message as Received, 'issue.created')
      expect((message as Received).body['actor']).toEqual({
        kind: 'service_account',
        id: accountId,
        displayName: `${SA_NAME_PREFIX}webhooks`,
      })
      await purgeServiceAccounts(h.context)
    })

    it('issue.created : le ticket, son auteur, et rien de plus', async () => {
      await arrange()

      const created = await createIssue(h.context, h.world, h.world.member, { title: 'Premier' })

      const [message, ...rest] = await received()
      expect(rest).toEqual([])
      expectBase(message as Received, 'issue.created')
      const body = (message as Received).body
      expect(body['actor']).toEqual({
        kind: 'user',
        id: h.world.member.id,
        displayName: h.world.member.email.split('@')[0],
      })
      expect(Object.keys(body['data']).sort()).toEqual(ISSUE_KEYS)
      expect(Object.keys(body['data'].status).sort()).toEqual(['category', 'id', 'name'])
      expect(Object.keys(body['data'].type).sort()).toEqual(['id', 'name'])
      expect(body['data']).toMatchObject({
        id: created.body.id,
        key: created.body.key,
        number: created.body.number,
        title: 'Premier',
        priority: 'medium',
        assignee: null,
        status: { name: 'À faire', category: 'todo' },
        type: { name: 'Tâche' },
      })
      expect((message as Received).raw).not.toContain(h.world.member.email)
    })

    it("le ticket porte son responsable sans courriel : identifiant et nom d'affichage", async () => {
      await arrange()

      await createIssue(h.context, h.world, h.world.lead, { assigneeId: h.world.member.id })

      const [message] = await received()
      expect(Object.keys(message?.body['data'].assignee).sort()).toEqual(['displayName', 'id'])
      expect(message?.raw).not.toContain('@')
    })

    it('issue.updated : les noms des champs changés, jamais les anciennes valeurs', async () => {
      await arrange()
      const created = await createIssue(h.context, h.world, h.world.member, {
        title: 'Ancien titre',
      })
      await received()
      h.receiver.reset()

      const edited = await send(
        h.context,
        h.world.member,
        'patch',
        `${h.world.base}/issues/${created.body.number}`,
        {
          version: created.body.version,
          title: 'Nouveau titre',
          priority: 'high',
        },
      )

      expect(edited.status).toBe(200)
      const [message] = await received()
      expectBase(message as Received, 'issue.updated')
      expect(Object.keys(message?.body['data']).sort()).toEqual(
        [...ISSUE_KEYS, 'changedFields'].sort(),
      )
      expect(message?.body['data'].changedFields).toEqual(['title', 'priority'])
      expect(message?.body['data']).toMatchObject({ title: 'Nouveau titre', priority: 'high' })
      expect(message?.raw).not.toContain('Ancien titre')
    })

    it('une modification sans différence ne produit rien', async () => {
      await arrange()
      const created = await createIssue(h.context, h.world, h.world.member, { title: 'Même' })
      await received()
      h.receiver.reset()

      await send(
        h.context,
        h.world.member,
        'patch',
        `${h.world.base}/issues/${created.body.number}`,
        {
          version: created.body.version,
          title: 'Même',
        },
      )

      expect(await received()).toEqual([])
    })

    it('issue.transitioned : après une transition, et après un déplacement de carte', async () => {
      await arrange()
      const created = await createIssue(h.context, h.world, h.world.member)
      await received()
      h.receiver.reset()
      const path = `${h.world.base}/issues/${created.body.number}`
      const offered = (await send(h.context, h.world.member, 'get', `${path}/transitions`)).body
        .transitions as {
        id: string
        name: string
      }[]

      const moved = await send(h.context, h.world.member, 'post', `${path}/transitions`, {
        transitionId: offered.find((entry) => entry.name === 'En cours')?.id,
        version: created.body.version,
      })
      const dragged = await send(h.context, h.world.member, 'post', `${h.world.base}/board/move`, {
        issueId: created.body.id,
        statusId: h.world.statuses['Terminé'],
        version: moved.body.version,
      })

      expect([moved.status, dragged.status]).toEqual([200, 200])
      const messages = await received()
      expect(messages.map((message) => message.body['event'])).toEqual([
        'issue.transitioned',
        'issue.transitioned',
      ])
      expect(messages.map((message) => message.body['data'].status.name)).toEqual([
        'En cours',
        'Terminé',
      ])
      expect(messages[1]?.body['data'].status.category).toBe('done')
      expect(Object.keys(messages[0]?.body['data']).sort()).toEqual(ISSUE_KEYS)
    })

    it('issue.transitioned par une règle automatique : sans acteur', async () => {
      await arrange()
      const created = await createIssue(h.context, h.world, h.world.member)
      await received()
      h.receiver.reset()

      const outcome = await h.context.app
        .get(IssueTransitionService)
        .performForRule(h.world.projectId, created.body.number, {
          targetStatusId: h.world.statuses['En cours'],
          fromDone: false,
          source: { kind: 'test' },
        })

      expect(outcome).toBe('moved')
      const [message] = await received()
      expectBase(message as Received, 'issue.transitioned')
      expect(message?.body['actor']).toBeNull()
    })

    it('issue.commented : la référence du ticket et le commentaire, pas son texte', async () => {
      await arrange()
      const created = await createIssue(h.context, h.world, h.world.member)
      await received()
      h.receiver.reset()

      const comment = await send(
        h.context,
        h.world.member,
        'post',
        `${h.world.base}/issues/${created.body.number}/comments`,
        { body: doc('Texte confidentiel') },
      )

      expect(comment.status).toBe(201)
      const [message] = await received()
      expectBase(message as Received, 'issue.commented')
      expect(message?.body['data']).toEqual({
        issue: { id: created.body.id, key: created.body.key, number: created.body.number },
        commentId: comment.body.id,
      })
      expect(message?.raw).not.toContain('confidentiel')
    })

    it('issue.deleted : le ticket tel qu il était', async () => {
      await arrange()
      const created = await createIssue(h.context, h.world, h.world.member, {
        title: 'À supprimer',
      })
      await received()
      h.receiver.reset()

      const removed = await send(
        h.context,
        h.world.admin,
        'delete',
        `${h.world.base}/issues/${created.body.number}`,
      )

      expect(removed.status).toBe(204)
      const [message] = await received()
      expectBase(message as Received, 'issue.deleted')
      expect(message?.body['data']).toMatchObject({ id: created.body.id, title: 'À supprimer' })
    })

    it('version.released : identifiant, nom et date de livraison', async () => {
      await arrange()
      const version = await send(h.context, h.world.lead, 'post', `${h.world.base}/versions`, {
        name: 'v1.0',
        releaseDate: '2027-02-01',
      })

      const released = await send(
        h.context,
        h.world.lead,
        'post',
        `${h.world.base}/versions/${version.body.id}/release`,
        {},
      )

      expect(released.status).toBe(200)
      const [message] = await received()
      expectBase(message as Received, 'version.released')
      expect(message?.body['data']).toEqual({
        id: version.body.id,
        name: 'v1.0',
        releasedAt: released.body.releaseDate,
      })
      expect(released.body.releaseDate).toMatch(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/)
    })
  })

  describe('choix des destinataires', () => {
    it("un changement sans webhook, ou dont l'événement n'est pas demandé, ne range rien", async () => {
      await createIssue(h.context, h.world, h.world.member)
      expect(await h.context.prisma.webhookDelivery.count()).toBe(0)

      await h.allow()
      const only = await h.hook({ events: ['issue.deleted'] })
      await createIssue(h.context, h.world, h.world.member)

      expect(await h.context.prisma.webhookDelivery.count()).toBe(0)
      expect(await h.rows(only.id)).toEqual([])
    })

    it("un webhook désactivé ne reçoit rien, et un autre projet n'est jamais servi", async () => {
      await h.allow()
      const off = await h.hook({ name: 'off', enabled: false })
      const other = await h.otherProject('WHF')
      const foreign = await send(h.context, other.admin, 'post', `${other.base}/webhooks`, {
        name: 'autre',
        url: h.receiver.url(),
        events: ['issue.created'],
      })
      expect(foreign.status).toBe(201)

      await createIssue(h.context, h.world, h.world.member)
      await createIssue(h.context, other, other.member)

      expect(await h.rows(off.id)).toEqual([])
      const rows = await h.rows(foreign.body.id)
      expect(rows).toHaveLength(1)
      expect(rows[0]?.payload).toMatchObject({ project: { key: 'WHF' } })
      await h.worker.drain()
      expect(h.receiver.requests).toHaveLength(1)
      expect(JSON.parse(h.receiver.requests[0]?.body ?? '{}').project.key).toBe('WHF')
    })
  })

  describe('pages', () => {
    it('page.created, page.updated (titre et contenu) et page.archived', async () => {
      await arrange()
      const space = await kb()

      const created = await send(h.context, h.world.member, 'post', `/api/spaces/${space}/pages`, {
        title: 'Guide',
      })
      await send(h.context, h.world.member, 'patch', `/api/pages/${created.body.id}`, {
        title: 'Guide 2',
      })
      await send(h.context, h.world.member, 'put', `/api/pages/${created.body.id}/content`, {
        content: doc('Corps secret'),
      })
      await send(h.context, h.world.lead, 'post', `/api/pages/${created.body.id}/archive`, {})

      const messages = await received(new Date(Date.now() + 2 * PAGE_UPDATE_WINDOW_MS))
      expect(messages.map((message) => message.body['event'])).toEqual([
        'page.created',
        'page.updated',
        'page.archived',
      ])
      for (const message of messages) {
        expect(Object.keys(message.body['data']).sort()).toEqual(['id', 'spaceKey', 'title'])
        expect(message.body['data'].id).toBe(created.body.id)
        expect(message.raw).not.toContain('secret')
      }
      expect(messages[0]?.body['data'].spaceKey).toBe('WHE')
      expect(messages[2]?.body['actor']).toMatchObject({ id: h.world.lead.id })
    })

    it("une page d'un espace autonome ne produit rien", async () => {
      await arrange()
      const space = await newSpace(h.context, 'WHS', h.world.admin)
      const page = await newPage(h.context, space.id, 'Hors projet', null, h.world.admin)

      await send(h.context, h.world.admin, 'patch', `/api/pages/${page}`, { title: 'Encore' })

      expect(await h.context.prisma.webhookDelivery.count()).toBe(0)
      await h.context.prisma.space.deleteMany({ where: { key: 'WHS' } })
    })

    it('une page sous restriction de lecture ne produit aucun événement, ni elle ni ses sous-pages', async () => {
      await arrange()
      const space = await kb()
      const secret = await newPage(h.context, space, 'Secrète', null, h.world.admin)
      const child = await newPage(h.context, space, 'Enfant', secret, h.world.admin)
      expect(
        (await restrict(h.context, h.world.admin, secret, 'view', [user(h.world.admin)])).status,
      ).toBe(200)

      await send(h.context, h.world.admin, 'patch', `/api/pages/${secret}`, { title: 'Secrète 2' })
      await send(h.context, h.world.admin, 'patch', `/api/pages/${child}`, { title: 'Enfant 2' })
      await send(h.context, h.world.admin, 'put', `/api/pages/${secret}/content`, {
        content: doc('x'),
      })
      await send(h.context, h.world.admin, 'post', `/api/pages/${secret}/archive`, {
        withChildren: true,
      })

      expect(await h.rows(hookId)).toEqual([])
    })

    it("une page restreinte entre l'émission et l'envoi est écartée, sans rien envoyer", async () => {
      await arrange()
      const space = await kb()
      const page = await newPage(h.context, space, 'Publique', null, h.world.admin)
      await send(h.context, h.world.admin, 'patch', `/api/pages/${page}`, { title: 'Publique 2' })
      expect(await h.rows(hookId)).toHaveLength(1)

      await restrict(h.context, h.world.admin, page, 'view', [user(h.world.admin)])
      await h.worker.drain()

      expect(h.receiver.requests).toEqual([])
      const [row] = await h.rows(hookId)
      expect(row).toMatchObject({ state: 'skipped', lastError: 'page_restricted' })
    })

    it('un tir de page.updated est regroupé : une livraison par page et par webhook et par minute', async () => {
      await arrange()
      const second = await h.hook({ name: 'second', events: ['page.updated'] })
      const space = await kb()
      const first = await newPage(h.context, space, 'A', null, h.world.admin)
      const other = await newPage(h.context, space, 'B', null, h.world.admin)

      for (const title of ['A1', 'A2', 'A3', 'A4']) {
        await send(h.context, h.world.member, 'patch', `/api/pages/${first}`, { title })
      }
      await send(h.context, h.world.member, 'patch', `/api/pages/${other}`, { title: 'B1' })

      expect(await h.rows(hookId)).toHaveLength(2)
      expect(await h.rows(second.id)).toHaveLength(2)
      const [mine] = (await h.rows(hookId)).filter(
        (row) => (row.payload as { data: { id: string } }).data.id === first,
      )
      expect((mine?.payload as { data: { title: string } }).data.title).toBe('A4')

      expect(await h.worker.drain(100, new Date())).toBe(4)
      h.receiver.reset()
      await send(h.context, h.world.member, 'patch', `/api/pages/${first}`, { title: 'A5' })
      await send(h.context, h.world.member, 'patch', `/api/pages/${first}`, { title: 'A6' })
      expect(await h.worker.drain(100, new Date())).toBe(0)
      expect(await h.worker.drain(100, new Date(Date.now() + PAGE_UPDATE_WINDOW_MS + 5_000))).toBe(
        2,
      )
      expect(h.receiver.requests.map((request) => JSON.parse(request.body).data.title)).toEqual([
        'A6',
        'A6',
      ])
    })
  })
})
