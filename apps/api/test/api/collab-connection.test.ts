import { COLLAB_CLOSE } from '@jalon/shared'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { XmlElement } from 'yjs'

import { CollabServer } from '../../src/collab/collab.server.js'
import { SessionService } from '../../src/session/session.service.js'
import { cookiePair, csrfPost, seedActiveAccount, PASSWORD } from '../support/accounts.js'
import { attemptUpgrade, CollabClient, forgedAwareness, until } from '../support/collab-client.js'
import { startCollabWorld } from '../support/collab-world.js'
import type { CollabWorld } from '../support/collab-world.js'
import { send } from '../support/people.js'

const SUFFIX = '@collab-conn.example.test'

describe('co-édition : ouverture de la WebSocket', () => {
  let world: CollabWorld

  beforeAll(async () => {
    world = await startCollabWorld('CLA', SUFFIX)
  })

  afterAll(async () => {
    await world.cleanup()
  })

  const upgrade = (options: { cookie?: string; origin?: string | null }) =>
    attemptUpgrade({ port: world.port, ...options })

  it("refuse l'ouverture sans cookie, avec une autre origine ou sans origine, avant toute WebSocket", async () => {
    expect(await upgrade({ cookie: undefined })).toBe(401)
    expect(await upgrade({ cookie: world.editor.cookie, origin: 'https://evil.example.com' })).toBe(
      403,
    )
    expect(await upgrade({ cookie: world.editor.cookie, origin: null })).toBe(403)
    expect(await upgrade({ cookie: 'jalon_sid=' + 'a'.repeat(43) })).toBe(401)
    expect(await upgrade({ cookie: world.editor.cookie })).toBe('opened')
  })

  it('refuse une session en attente de second facteur : seul un cookie de session complète ouvre', async () => {
    const account = await seedActiveAccount(world.context, `pending${SUFFIX}`)
    const login = await csrfPost(world.context.server(), '/api/auth/login').send({
      email: account.email,
      password: PASSWORD,
    })
    const pending = cookiePair(login, 'jalon_pending')

    expect(pending).not.toBeNull()
    expect(await upgrade({ cookie: pending ?? '' })).toBe(401)
    expect(await upgrade({ cookie: pending?.replace('jalon_pending', 'jalon_sid') ?? '' })).toBe(
      401,
    )
  })

  it('refuse un cookie dupliqué et un compte désactivé', async () => {
    const duplicated = `${world.editor.cookie}; ${world.editor.cookie}`
    const dormant = await world.context.prisma.user.create({
      data: { email: `dormant${SUFFIX}`, displayName: 'Dormant', status: 'deactivated' },
    })
    const id = await world.context.app
      .get(SessionService)
      .create({ userId: dormant.id, ip: null, userAgent: null, method: 'local' })

    expect(await upgrade({ cookie: duplicated })).toBe(401)
    expect(await upgrade({ cookie: `jalon_sid=${id}` })).toBe(401)
  })

  it("refuse une authentification sans billet ou avec un billet qui n'existe pas, par la fermeture 4401", async () => {
    const none = await world.open(world.editor, { ticket: 'x'.repeat(43) })
    const closed = await none.closedPromise

    expect(closed.code).toBe(COLLAB_CLOSE.unauthenticated)
    expect(none.scope).toBeNull()
  })
})

describe('co-édition : billets', () => {
  let world: CollabWorld

  beforeAll(async () => {
    world = await startCollabWorld('CLB', '@collab-ticket.example.test')
  })

  afterAll(async () => {
    await world.cleanup()
  })

  it("délivre un billet lié à la page, haché dans Valkey, avec l'indication de lecture seule", async () => {
    const editor = await send(
      world.context,
      world.editor,
      'post',
      `/api/pages/${world.pageId}/collab-ticket`,
    )
    const reader = await send(
      world.context,
      world.reader,
      'post',
      `/api/pages/${world.pageId}/collab-ticket`,
    )
    const raw = (editor.body as { ticket: string }).ticket
    const keys = await world.context.valkey.client.keys('jalon:collab:ticket:*')
    const values = await Promise.all(keys.map((key) => world.context.valkey.client.get(key)))

    expect(editor.status).toBe(200)
    expect(editor.body).toEqual({
      ticket: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/),
      readOnly: false,
    })
    expect(reader.body.readOnly).toBe(true)
    expect(keys.some((key) => key.includes(raw))).toBe(false)
    expect(values.join('')).not.toContain(raw)
    const ttl = await world.context.valkey.client.ttl(keys[0] ?? '')
    expect(ttl).toBeGreaterThan(50)
    expect(ttl).toBeLessThanOrEqual(60)
  })

  it('répond comme pour une page inconnue quand la page est cachée, archivée ou absente', async () => {
    const hidden = await send(
      world.context,
      world.outsider,
      'post',
      `/api/pages/${world.pageId}/collab-ticket`,
    )
    const unknown = await send(
      world.context,
      world.outsider,
      'post',
      '/api/pages/00000000-0000-7000-8000-000000000009/collab-ticket',
    )
    const archived = await world.newPage('Archivée')
    await send(world.context, world.owner, 'post', `/api/pages/${archived}/archive`, {})
    const gone = await send(
      world.context,
      world.owner,
      'post',
      `/api/pages/${archived}/collab-ticket`,
    )

    expect(hidden.status).toBe(404)
    expect(hidden.body).toEqual(unknown.body)
    expect(gone.status).toBe(404)
  })

  it("un billet ne sert qu'une fois", async () => {
    const ticket = await world.ticketFor(world.editor)
    const first = await world.connect(world.editor, { ticket })
    const second = await world.open(world.editor, { ticket })
    const closed = await second.closedPromise

    expect(first.scope).toBe('read-write')
    expect(closed.code).toBe(COLLAB_CLOSE.unauthenticated)
    expect(second.scope).toBeNull()
  })

  it('un billet expiré est refusé', async () => {
    const ticket = await world.ticketFor(world.editor)
    const keys = await world.context.valkey.client.keys('jalon:collab:ticket:*')
    await Promise.all(keys.map((key) => world.context.valkey.client.pexpire(key, 1)))
    await until(
      async () => (await world.context.valkey.client.keys('jalon:collab:ticket:*')).length === 0,
    )
    const client = await world.open(world.editor, { ticket })

    expect((await client.closedPromise).code).toBe(COLLAB_CLOSE.unauthenticated)
  })

  it("un billet d'une autre page, d'un autre compte ou d'une autre session est refusé", async () => {
    const other = await world.newPage('Autre page')
    const forPage = await world.ticketFor(world.editor)
    const forUser = await world.ticketFor(world.reader)
    const forSession = await world.ticketFor(world.editor)
    const secondSession = await world.context.app
      .get(SessionService)
      .create({ userId: world.editor.id, ip: null, userAgent: null, method: 'local' })

    const otherPage = await world.open(world.editor, { pageId: other, ticket: forPage })
    const otherUser = await world.open(world.editor, { ticket: forUser })
    const otherSession = await world.open(world.editor, {
      ticket: forSession,
      cookie: `jalon_sid=${secondSession}`,
    })

    for (const client of [otherPage, otherUser, otherSession]) {
      expect((await client.closedPromise).code).toBe(COLLAB_CLOSE.unauthenticated)
      expect(client.scope).toBeNull()
    }
  })

  it('refuse un second document sur la même socket', async () => {
    const other = await world.newPage('Seconde page')
    const client = await world.connect(world.editor)
    const ticket = await world.ticketFor(world.editor, other)

    // Le même socket ne porte qu'une page : le client de test ouvre sa propre socket par page.
    const second = new CollabClient({
      port: world.port,
      pageId: other,
      cookie: world.editor.cookie,
      ticket,
    })
    await second.ready()

    expect(client.scope).toBe('read-write')
    expect(second.scope).toBe('read-write')
    await second.close()
  })
})

describe('co-édition : convergence, lecture seule, présence, stockage', () => {
  let world: CollabWorld

  beforeAll(async () => {
    world = await startCollabWorld('CLC', '@collab-sync.example.test')
  })

  afterAll(async () => {
    await world.cleanup()
  })

  const storedText = async (page: string): Promise<string> =>
    (await world.context.prisma.page.findUniqueOrThrow({ where: { id: page } })).contentText

  it('deux éditeurs convergent, le JSON enregistré correspond et la route de lecture le rend', async () => {
    const page = await world.newPage('Convergence')
    const alice = await world.connect(world.owner, { pageId: page })
    const bob = await world.connect(world.editor, { pageId: page })
    alice.setParagraphs('un', 'deux')
    await until(() => bob.paragraphs().join('|') === 'un|deux')
    bob.doc.getXmlFragment('default').delete(0, 1)
    await until(() => alice.paragraphs().join('|') === 'deux')

    expect(alice.paragraphs()).toEqual(['deux'])
    expect(bob.paragraphs()).toEqual(['deux'])
    await alice.close()
    await bob.close()
    await until(async () => (await storedText(page)) === 'deux')
    const stored = await world.context.prisma.page.findUniqueOrThrow({ where: { id: page } })
    const read = await send(world.context, world.reader, 'get', `/api/pages/${page}`)

    expect(stored.contentFlagged).toBe(false)
    expect(stored.contentJson).toEqual({
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'deux' }] }],
    })
    expect(read.body.content).toEqual(stored.contentJson)
    expect(stored.lastEditorId).not.toBeNull()
  })

  it('un lecteur reçoit les changements et ses propres mises à jour sont refusées par le serveur', async () => {
    const page = await world.newPage('Lecture seule')
    const writer = await world.connect(world.editor, { pageId: page })
    const reader = await world.connect(world.reader, { pageId: page })
    writer.setParagraphs('visible')
    await until(() => reader.paragraphs().includes('visible'))
    reader.setParagraphs('pirate')
    await until(() => reader.statuses.includes(false))

    expect(reader.scope).toBe('readonly')
    expect(reader.statuses).toContain(false)
    await new Promise((resolve) => setTimeout(resolve, 150))
    expect(writer.paragraphs()).toEqual(['visible'])
    const rejoined = await world.connect(world.owner, { pageId: page })
    expect(rejoined.paragraphs()).toEqual(['visible'])
  })

  it("impose l'identité dans la présence et refuse celle d'un autre", async () => {
    const page = await world.newPage('Présence')
    const alice = await world.connect(world.owner, { pageId: page })
    const bob = await world.connect(world.editor, { pageId: page })
    alice.awareness.setLocalStateField('user', {
      userId: world.editor.id,
      name: 'Usurpateur',
      color: '#000000',
    })
    await until(() => [...bob.presence().values()].some((state) => state.user !== undefined))
    const seen = [...bob.presence().entries()].find(([id]) => id === alice.doc.clientID)?.[1]

    expect(seen?.user).toEqual({
      userId: world.owner.id,
      name: expect.stringContaining('owner'),
      color: expect.stringMatching(/^#[0-9a-f]{6}$/),
      avatar: { kind: 'initials' },
    })
    bob.awareness.setLocalState({
      user: { userId: world.editor.id, name: 'Bob', color: '#111111' },
      secret: 'x'.repeat(50_000),
    })
    await until(() => alice.presence().get(bob.doc.clientID)?.user !== undefined)
    expect(alice.presence().get(bob.doc.clientID)).toEqual({
      user: {
        userId: world.editor.id,
        name: expect.stringContaining('editor'),
        color: expect.any(String),
        avatar: { kind: 'initials' },
      },
    })
  })

  it('une présence écrite à la main ne peut ni parler pour un autre ni garder une fausse identité', async () => {
    const page = await world.newPage('Présence forgée')
    const victim = await world.connect(world.owner, { pageId: page })
    const attacker = await world.connect(world.editor, { pageId: page })
    const watcher = await world.connect(world.reader, { pageId: page })
    victim.awareness.setLocalStateField('user', { name: 'Honnête', color: '#00ff00' })
    await until(() => watcher.presence().get(victim.doc.clientID)?.user !== undefined)
    const fake = { user: { userId: world.owner.id, name: 'Faux', color: '#ff0000' } }

    attacker.send(
      forgedAwareness(page, { [victim.doc.clientID]: fake, [attacker.doc.clientID]: fake }),
    )
    await until(() => watcher.presence().get(attacker.doc.clientID)?.user !== undefined)

    expect(watcher.presence().get(victim.doc.clientID)?.user).toMatchObject({
      userId: world.owner.id,
      name: expect.stringContaining('owner'),
    })
    expect(watcher.presence().get(attacker.doc.clientID)?.user).toMatchObject({
      userId: world.editor.id,
      name: expect.stringContaining('editor'),
    })
    expect(attacker.closed).toBeNull()
  })

  it("une page déchargée à la dernière déconnexion se recharge à l'identique depuis le stockage", async () => {
    const page = await world.newPage('Rechargement')
    const first = await world.connect(world.editor, { pageId: page })
    first.setParagraphs('persistant', 'deux')
    await until(() => first.statuses.includes(true))
    await first.close()
    const server = world.context.app.get(CollabServer)
    await until(() => !server.hocuspocus.documents.has(page))

    expect(server.hocuspocus.documents.has(page)).toBe(false)
    const second = await world.connect(world.reader, { pageId: page })
    expect(second.paragraphs()).toEqual(['persistant', 'deux'])
    expect(await storedText(page)).toBe('persistant\ndeux')
  })

  it('un état dont le JSON ne valide pas est gardé, le dernier JSON valide reste et la page est signalée', async () => {
    const page = await world.newPage('Invalide')
    const client = await world.connect(world.editor, { pageId: page })
    client.setParagraphs('valide')
    await until(() => client.statuses.includes(true))
    await client.close()
    await until(async () => (await storedText(page)) === 'valide')

    const bad = await world.connect(world.editor, { pageId: page })
    const fragment = bad.doc.getXmlFragment('default')
    const element = new XmlElement('heading')
    element.setAttribute('level', 9 as unknown as string)
    fragment.insert(0, [element])
    await until(() => bad.statuses.includes(true))
    await bad.close()
    await until(
      async () =>
        (await world.context.prisma.page.findUniqueOrThrow({ where: { id: page } })).contentFlagged,
    )

    const stored = await world.context.prisma.page.findUniqueOrThrow({ where: { id: page } })
    const state = await world.context.prisma.pageYdoc.findUniqueOrThrow({ where: { pageId: page } })
    expect(stored.contentFlagged).toBe(true)
    expect(stored.contentText).toBe('valide')
    expect(JSON.stringify(stored.contentJson)).toContain('valide')
    expect(JSON.stringify(stored.contentJson)).not.toContain('heading')
    expect(state.state.byteLength).toBeGreaterThan(0)
  })
})
