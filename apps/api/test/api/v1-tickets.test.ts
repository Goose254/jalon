import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { clearStoredFiles, pngBytes, mentionDoc, textDoc, upload } from '../support/content.js'
import { purgePeople, send, withInstanceRole } from '../support/people.js'
import type { Person } from '../support/people.js'
import {
  grantToServiceAccount,
  issueToken,
  purgeServiceAccounts,
  seedServiceAccount,
  v1,
} from '../support/service-accounts.js'
import { createIssue, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@v1tickets.example.test'
const SA_NAME = 'sa-test-tickets'

const TICKET_KEYS = [
  'archivedAt',
  'assignee',
  'attachmentCount',
  'commentCount',
  'createdAt',
  'custom',
  'description',
  'dueDate',
  'epicColor',
  'fixVersion',
  'id',
  'key',
  'labels',
  'number',
  'parent',
  'points',
  'priority',
  'projectId',
  'reporter',
  'sprint',
  'startDate',
  'status',
  'subtaskCount',
  'title',
  'type',
  'updatedAt',
  'version',
]

describe('API publique : projets, tickets, planification et recherche', () => {
  let context: AccountsContext
  let world: TicketWorld
  let admin: Person
  let token: string
  let accountId: string

  const post = (path: string, body: object, headers: Record<string, string> = {}) => {
    const test = v1(context, 'post', path, token)
    for (const [name, value] of Object.entries(headers)) {
      test.set(name, value)
    }

    return test.send(body)
  }

  const newTicket = async (
    title: string,
    extra: object = {},
  ): Promise<{ key: string; version: number }> => {
    const created = await post('/projects/SAV1T/tickets', {
      typeId: world.types['Tâche'],
      title,
      ...extra,
    })
    expect(created.status).toBe(201)

    return created.body as { key: string; version: number }
  }

  beforeAll(async () => {
    context = await createAccountsApp()
    await clearStoredFiles()
    world = await seedTicketWorld(context, SUFFIX, 'SAV1T')
    admin = await withInstanceRole(context, `root${SUFFIX}`, 'instance-admin')
    accountId = await seedServiceAccount(context, admin.id, 'tickets')
    await grantToServiceAccount(context, accountId, 'project-lead', { projectId: world.projectId })
    token = (await issueToken(context, admin.id, accountId)).token
  })

  afterAll(async () => {
    await purgeServiceAccounts(context)
    await purgePeople(context, SUFFIX, ['SAV1T'])
    await flushTestValkey(context.valkey.client)
    await clearStoredFiles()
    await context.app.close()
  })

  it('lit un projet par clé ou par identifiant, avec les clés du jeton', async () => {
    const byKey = await v1(context, 'get', '/projects/SAV1T', token)
    const byId = await v1(context, 'get', `/projects/${world.projectId}`, token)
    expect(byKey.status).toBe(200)
    expect(byKey.body).toEqual(byId.body)
    expect(Object.keys(byKey.body).sort()).toEqual([
      'archivedAt',
      'category',
      'createdAt',
      'description',
      'entryTab',
      'id',
      'key',
      'lead',
      'name',
      'permissions',
      'sprintsEnabled',
    ])
    expect(byKey.body.permissions).toContain('issue.assign')
    expect(byKey.body.permissions).not.toContain('project.settings.manage')
    expect((await v1(context, 'get', '/projects/savt1', token)).status).toBe(404)
    expect((await v1(context, 'get', '/projects/sav1t', token)).status).toBe(200)
  })

  it('crée un ticket au nom du compte de service, avec une forme publique sans champ interne', async () => {
    const created = await post('/projects/SAV1T/tickets', {
      typeId: world.types['Tâche'],
      title: 'Créé par un jeton',
      priority: 'high',
      labels: ['api'],
    })
    expect(created.status).toBe(201)
    expect(Object.keys(created.body).sort()).toEqual(TICKET_KEYS)
    expect(created.body).toMatchObject({
      key: 'SAV1T-1',
      title: 'Créé par un jeton',
      priority: 'high',
      labels: ['api'],
      reporter: { id: accountId, displayName: SA_NAME, kind: 'service_account' },
      version: 1,
    })
    expect(created.body.createdAt).toMatch(/^\d{4}-\d\d-\d\dT.*Z$/)
    expect(JSON.stringify(created.body)).not.toMatch(/rank|watching|icon|color/)

    const read = await v1(context, 'get', '/tickets/SAV1T-1', token)
    expect(read.body).toEqual(created.body)
    expect((await v1(context, 'get', '/tickets/sav1t-1', token)).status).toBe(200)
    expect((await v1(context, 'get', '/tickets/SAV1T-999', token)).status).toBe(404)
    expect((await v1(context, 'get', '/tickets/pas-une-cle', token)).status).toBe(404)
  })

  it('accepte une référence de page dans la description et dans un commentaire, et refuse un tableau', async () => {
    const pageRef = (pageId: string): object => ({
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'pageRef', attrs: { pageId } }] }],
    })
    const PAGE_ID = '00000000-0000-7000-8000-0000000000aa'

    const created = await post('/projects/SAV1T/tickets', {
      typeId: world.types['Tâche'],
      title: 'Cite une page',
      description: pageRef(PAGE_ID),
    })
    const comment = await post(`/tickets/${created.body.key}/comments`, { body: pageRef(PAGE_ID) })
    const table = await post('/projects/SAV1T/tickets', {
      typeId: world.types['Tâche'],
      title: 'Avec un tableau',
      description: { type: 'doc', content: [{ type: 'table', content: [] }] },
    })

    expect([created.status, comment.status, table.status]).toEqual([201, 201, 400])
    expect(created.body.description).toEqual(pageRef(PAGE_ID))
  })

  it("refuse une création invalide ou hors du schéma, avec le corps d'erreur uniforme", async () => {
    const empty = await post('/projects/SAV1T/tickets', {})
    expect(empty.status).toBe(400)
    expect(empty.body).toEqual({
      error: { status: 400, reason: 'invalid_request', message: 'The request is not valid.' },
    })
    expect(
      (
        await post('/projects/SAV1T/tickets', {
          typeId: world.types['Tâche'],
          title: 'x',
          extra: 1,
        })
      ).status,
    ).toBe(400)
    expect(
      (
        await post('/projects/SAV1T/tickets', {
          typeId: world.types['Tâche'],
          title: 'x',
          assigneeId: accountId,
        })
      ).status,
    ).toBe(400)
  })

  it('modifie avec la version : une version périmée est un 409 `stale`, sans le ticket interne', async () => {
    const ticket = await newTicket('À modifier')
    const edited = await v1(context, 'patch', `/tickets/${ticket.key}`, token).send({
      version: ticket.version,
      title: 'Modifié',
      labels: ['x'],
    })
    expect(edited.status).toBe(200)
    expect(edited.body).toMatchObject({
      title: 'Modifié',
      labels: ['x'],
      version: ticket.version + 1,
    })
    const stale = await v1(context, 'patch', `/tickets/${ticket.key}`, token).send({
      version: ticket.version,
      title: 'Encore',
    })
    expect(stale.status).toBe(409)
    expect(stale.body).toEqual({
      error: {
        status: 409,
        reason: 'stale',
        message: 'The request conflicts with the current state of the resource.',
      },
    })
    expect(
      (await v1(context, 'patch', `/tickets/${ticket.key}`, token).send({ title: 'sans version' }))
        .status,
    ).toBe(400)
  })

  it('liste les passages offerts, passe le ticket à un autre statut et refuse un passage interdit', async () => {
    const ticket = await newTicket('À déplacer')
    const transitions = await v1(context, 'get', `/tickets/${ticket.key}/transitions`, token)
    expect(transitions.status).toBe(200)
    expect(transitions.body.nextCursor).toBeNull()
    const first = transitions.body.items[0] as {
      id: string
      toStatus: { id: string; name: string }
    }
    expect(Object.keys(first).sort()).toEqual(['id', 'name', 'toStatus'])

    const moved = await post(`/tickets/${ticket.key}/transitions`, {
      transitionId: first.id,
      version: ticket.version,
    })
    expect(moved.status).toBe(200)
    expect(moved.body.status.id).toBe(first.toStatus.id)
    const again = await post(`/tickets/${ticket.key}/transitions`, {
      transitionId: first.id,
      version: ticket.version,
    })
    expect(again.status).toBe(409)
    expect(again.body.error.reason).toBe('stale')
    const unknown = await post(`/tickets/${ticket.key}/transitions`, {
      transitionId: '00000000-0000-7000-8000-000000000009',
      version: moved.body.version,
    })
    expect(unknown.status).toBe(404)
  })

  describe('liste et filtres', () => {
    beforeAll(async () => {
      await newTicket('Filtre alpha', { labels: ['lot-a'], priority: 'highest' })
      await newTicket('Filtre bêta', { labels: ['lot-a', 'lot-b'], priority: 'low' })
      await createIssue(context, world, world.member, {
        title: 'Filtre gamma de Camille',
        assigneeId: world.member.id,
      })
    })

    it('filtre par projet, type, priorité, étiquette, responsable, texte et date de mise à jour', async () => {
      const titles = async (query: string): Promise<string[]> =>
        ((await v1(context, 'get', `/tickets?${query}`, token)).body.items as { title: string }[])
          .map((item) => item.title)
          .sort()

      expect(await titles('label=lot-a')).toEqual(['Filtre alpha', 'Filtre bêta'])
      expect(await titles('label=lot-a&label=lot-b')).toEqual(['Filtre bêta'])
      expect(await titles('priority=highest')).toEqual(['Filtre alpha'])
      expect(await titles(`assignee=${world.member.id}`)).toEqual(['Filtre gamma de Camille'])
      expect(await titles('assignee=none&q=Filtre')).toEqual(['Filtre alpha', 'Filtre bêta'])
      expect(await titles('q=gamma')).toEqual(['Filtre gamma de Camille'])
      expect(await titles(`type=${world.types['Bug']}`)).toEqual([])
      expect(await titles('project=SAV1T&label=lot-b')).toEqual(['Filtre bêta'])
      expect(
        await titles(
          `updatedSince=${encodeURIComponent(new Date(Date.now() + 60_000).toISOString())}`,
        ),
      ).toEqual([])
      expect(
        (
          await titles(
            `updatedSince=${encodeURIComponent(new Date(Date.now() - 3_600_000).toISOString())}`,
          )
        ).length,
      ).toBeGreaterThan(3)
      expect((await v1(context, 'get', '/tickets?statut=x', token)).status).toBe(400)
      expect((await v1(context, 'get', '/tickets?updatedSince=hier', token)).status).toBe(400)
    })

    it('pagine par curseur, sans doublon ni oubli', async () => {
      const all = (await v1(context, 'get', '/tickets?limit=100', token)).body.items as {
        key: string
      }[]
      const seen: string[] = []
      let cursor: string | null = null
      let pages = 0
      do {
        const url: string = `/tickets?limit=2${cursor === null ? '' : `&cursor=${encodeURIComponent(cursor)}`}`
        const page = await v1(context, 'get', url, token)
        expect(page.status).toBe(200)
        expect(page.body.items.length).toBeLessThanOrEqual(2)
        seen.push(...(page.body.items as { key: string }[]).map((item) => item.key))
        cursor = page.body.nextCursor as string | null
        pages += 1
      } while (cursor !== null)
      expect(pages).toBeGreaterThan(1)
      expect(seen).toEqual(all.map((item) => item.key))
      expect((await v1(context, 'get', '/tickets?cursor=pasuncurseur', token)).status).toBe(400)
      expect((await v1(context, 'get', '/tickets?limit=101', token)).status).toBe(400)
    })
  })

  describe('commentaires et pièces jointes', () => {
    it('commente au nom du compte, notifie les mentions, et les affiche avec le compte comme auteur', async () => {
      const ticket = await newTicket('À commenter')
      const comment = await post(`/tickets/${ticket.key}/comments`, {
        body: mentionDoc(world.member.id, 'Camille'),
      })
      expect(comment.status).toBe(201)
      expect(comment.body).toMatchObject({
        author: { id: accountId, displayName: SA_NAME },
        editedAt: null,
      })
      expect(Object.keys(comment.body).sort()).toEqual([
        'author',
        'body',
        'createdAt',
        'editedAt',
        'id',
      ])

      const listed = await v1(context, 'get', `/tickets/${ticket.key}/comments`, token)
      expect(listed.body).toEqual({ items: [comment.body], nextCursor: null })
      expect(
        (await post(`/tickets/${ticket.key}/comments`, { body: { type: 'doc', content: [] } }))
          .status,
      ).toBe(400)
      expect(
        (
          await post(`/tickets/${ticket.key}/comments`, {
            body: mentionDoc('00000000-0000-7000-8000-000000000009'),
          })
        ).status,
      ).toBe(400)

      const notifications = await send(context, world.member, 'get', '/api/notifications')
      const mention = (
        notifications.body.notifications as {
          kind: string
          actor: { displayName: string } | null
        }[]
      ).find((entry) => entry.kind === 'mentioned')
      expect(mention?.actor).toMatchObject({ displayName: SA_NAME, kind: 'service_account' })

      const history = await send(
        context,
        world.member,
        'get',
        `/api/projects/${world.projectId}/issues/${ticket.key.split('-')[1]}/history`,
      )
      expect(history.status).toBe(200)
    })

    it("montre le compte de service comme auteur dans l'historique d'un ticket qu'il modifie", async () => {
      const ticket = await newTicket('Historique')
      await v1(context, 'patch', `/tickets/${ticket.key}`, token).send({
        version: ticket.version,
        title: 'Historique 2',
      })
      const history = await send(
        context,
        world.member,
        'get',
        `${world.base}/issues/${ticket.key.split('-')[1]}/history`,
      )
      const actors = (
        history.body.changes as {
          field: string
          actor: { id: string; displayName: string; kind: string; avatar: object } | null
        }[]
      )
        .filter((change) => change.field === 'title')
        .map((change) => change.actor)
      expect(actors).toEqual([
        {
          id: accountId,
          displayName: SA_NAME,
          kind: 'service_account',
          avatar: { kind: 'initials' },
        },
      ])
    })

    it('liste et télécharge les pièces jointes avec les en-têtes de téléchargement sûrs', async () => {
      const ticket = await newTicket('Avec fichier')
      const number = ticket.key.split('-')[1]
      const sent = await upload(
        context,
        world.member,
        `${world.base}/issues/${number}/attachments`,
        { content: pngBytes('contenu'), filename: 'image.png', contentType: 'image/png' },
      )
      expect(sent.status).toBe(201)
      const listed = await v1(context, 'get', `/tickets/${ticket.key}/attachments`, token)
      expect(listed.body.items).toHaveLength(1)
      expect(Object.keys(listed.body.items[0]).sort()).toEqual([
        'contentType',
        'createdAt',
        'fileName',
        'id',
        'sha256',
        'size',
        'uploader',
      ])
      const file = await v1(
        context,
        'get',
        `/tickets/${ticket.key}/attachments/${listed.body.items[0].id}/content`,
        token,
      )
      expect(file.status).toBe(200)
      expect(file.headers['x-content-type-options']).toBe('nosniff')
      expect(file.headers['content-type']).toContain('image/png')
      expect(
        (
          await v1(
            context,
            'get',
            `/tickets/${ticket.key}/attachments/${'0'.repeat(8)}-0000-7000-8000-000000000001/content`,
            token,
          )
        ).status,
      ).toBe(404)
    })
  })

  describe('versions, sprints et recherche', () => {
    it('lit les versions et les sprints du projet', async () => {
      const version = await send(context, world.lead, 'post', `${world.base}/versions`, {
        name: 'v1.0',
      })
      expect(version.status).toBe(201)
      const versions = await v1(context, 'get', '/projects/SAV1T/versions', token)
      expect(versions.body.items).toHaveLength(1)
      expect(Object.keys(versions.body.items[0]).sort()).toEqual([
        'description',
        'id',
        'name',
        'releaseDate',
        'releasedAt',
        'startDate',
        'state',
        'totals',
      ])
      expect(
        (await v1(context, 'get', `/projects/SAV1T/versions/${version.body.id}`, token)).body,
      ).toEqual(versions.body.items[0])

      expect((await v1(context, 'get', '/projects/SAV1T/sprints', token)).body.items).toEqual([])
      await send(context, world.lead, 'put', `${world.base}/sprints/enabled`, { enabled: true })
      const sprint = await send(context, world.lead, 'post', `${world.base}/sprints`, {
        name: 'Sprint 1',
      })
      expect(sprint.status).toBe(201)
      const sprints = await v1(context, 'get', '/projects/SAV1T/sprints', token)
      expect(sprints.body.items).toHaveLength(1)
      expect(Object.keys(sprints.body.items[0]).sort()).toEqual([
        'completedAt',
        'endDate',
        'goal',
        'id',
        'name',
        'startDate',
        'startedAt',
        'state',
        'totals',
      ])
      expect(
        (await v1(context, 'get', `/projects/SAV1T/sprints/${sprint.body.id}`, token)).body.name,
      ).toBe('Sprint 1')
      expect(
        (
          await v1(
            context,
            'get',
            `/projects/SAV1T/sprints/${'0'.repeat(8)}-0000-7000-8000-000000000001`,
            token,
          )
        ).status,
      ).toBe(404)
    })

    it('cherche dans les tickets, sans pagination', async () => {
      const found = await v1(context, 'get', '/search?q=Filtre%20alpha', token)
      expect(found.status).toBe(200)
      expect(found.body.nextCursor).toBeNull()
      expect(found.body.items[0]).toMatchObject({ kind: 'issue', title: 'Filtre alpha' })
      expect((await v1(context, 'get', '/search?q=a', token)).status).toBe(400)
      expect((await v1(context, 'get', '/search', token)).status).toBe(400)
    })
  })

  describe('Idempotency-Key', () => {
    const body = (title: string): object => ({ typeId: world.types['Tâche'], title })

    it('rend le premier résultat pour la même clé et le même corps, sans rien créer de plus', async () => {
      const before = await context.prisma.issue.count({ where: { projectId: world.projectId } })
      const first = await post('/projects/SAV1T/tickets', body('Idempotent'), {
        'Idempotency-Key': 'cle-1',
      })
      const second = await post('/projects/SAV1T/tickets', body('Idempotent'), {
        'Idempotency-Key': 'cle-1',
      })
      expect(first.status).toBe(201)
      expect(second.status).toBe(201)
      expect(second.body).toEqual(first.body)
      expect(await context.prisma.issue.count({ where: { projectId: world.projectId } })).toBe(
        before + 1,
      )
    })

    it('refuse en 409 la même clé avec un autre corps ou une autre route', async () => {
      await post('/projects/SAV1T/tickets', body('Premier'), { 'Idempotency-Key': 'cle-2' })
      const other = await post('/projects/SAV1T/tickets', body('Second'), {
        'Idempotency-Key': 'cle-2',
      })
      expect(other.status).toBe(409)
      expect(other.body.error.reason).toBe('idempotency_key_reused')
      const ticket = await newTicket('Pour la route')
      const route = await post(
        `/tickets/${ticket.key}/comments`,
        { body: textDoc('x') },
        { 'Idempotency-Key': 'cle-2' },
      )
      expect(route.status).toBe(409)
    })

    it('ne confond ni deux clés ni deux jetons, et refuse une clé mal formée', async () => {
      const a = await post('/projects/SAV1T/tickets', body('Deux clés'), {
        'Idempotency-Key': 'cle-a',
      })
      const b = await post('/projects/SAV1T/tickets', body('Deux clés'), {
        'Idempotency-Key': 'cle-b',
      })
      expect(a.body.key).not.toBe(b.body.key)

      const other = (await issueToken(context, admin.id, accountId)).token
      const mine = await post('/projects/SAV1T/tickets', body('Deux jetons'), {
        'Idempotency-Key': 'cle-c',
      })
      const theirs = await v1(context, 'post', '/projects/SAV1T/tickets', other)
        .set('Idempotency-Key', 'cle-c')
        .send(body('Deux jetons'))
      expect(theirs.body.key).not.toBe(mine.body.key)

      expect(
        (await post('/projects/SAV1T/tickets', body('x'), { 'Idempotency-Key': 'clé avec espace' }))
          .status,
      ).toBe(400)
      expect(
        (await post('/projects/SAV1T/tickets', body('x'), { 'Idempotency-Key': 'a'.repeat(256) }))
          .status,
      ).toBe(400)
    })

    it('libère la clé quand la création échoue, et oublie les clés après 24 heures', async () => {
      const failed = await post(
        '/projects/SAV1T/tickets',
        { typeId: world.types['Tâche'] },
        { 'Idempotency-Key': 'cle-d' },
      )
      expect(failed.status).toBe(400)
      const retried = await post('/projects/SAV1T/tickets', body('Réessayé'), {
        'Idempotency-Key': 'cle-d',
      })
      expect(retried.status).toBe(201)

      await context.prisma.apiIdempotency.updateMany({
        data: { createdAt: new Date(Date.now() - 25 * 3_600_000) },
      })
      const later = await post('/projects/SAV1T/tickets', body('Autre corps'), {
        'Idempotency-Key': 'cle-d',
      })
      expect(later.status).toBe(201)
      expect(later.body.key).not.toBe(retried.body.key)
    })
  })
})
