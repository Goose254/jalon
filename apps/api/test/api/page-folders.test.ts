import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { joinSpace, newSpace, purgeSpaces } from '../support/documents.js'
import { person, purgePeople, send } from '../support/people.js'
import type { Person } from '../support/people.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@page-folders.example.test'
const KEY = 'PFD'

describe('dossiers, icônes et conversions', () => {
  let context: AccountsContext
  let owner: Person
  let viewer: Person
  let spaceId: string

  beforeAll(async () => {
    context = await createAccountsApp()
    owner = await person(context, `owner${SUFFIX}`)
    viewer = await person(context, `viewer${SUFFIX}`)
    spaceId = (await newSpace(context, KEY, owner)).id
    await joinSpace(context, viewer, 'space-viewer', spaceId)
  })

  afterAll(async () => {
    await purgeSpaces(context, [KEY])
    await purgePeople(context, SUFFIX)
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  const create = (body: object, who: Person = owner) =>
    send(context, who, 'post', `/api/spaces/${spaceId}/pages`, body)

  const folder = async (title: string, parentId: string | null = null): Promise<string> => {
    const response = await create({ title, kind: 'folder', parentId })
    expect(response.status).toBe(201)

    return response.body.id as string
  }

  it('une page est une page par défaut, un dossier se crée avec son genre, son icône et sa couleur', async () => {
    const page = await create({ title: 'Une page' })
    const made = await create({
      title: 'Un dossier',
      kind: 'folder',
      icon: 'rocket',
      iconColor: 'ok',
    })

    expect(page.body).toMatchObject({ kind: 'page', icon: null, iconColor: null })
    expect(made.body).toMatchObject({ kind: 'folder', icon: 'rocket', iconColor: 'ok' })
    expect(made.body.content).toEqual({ type: 'doc', content: [{ type: 'paragraph' }] })
  })

  it("l'icône et la couleur se valident contre le catalogue", async () => {
    for (const body of [
      { title: 'x', icon: 'emoji' },
      { title: 'x', icon: '\u{1F680}' },
      { title: 'x', iconColor: '#ff0000' },
      { title: 'x', iconColor: 'rouge' },
    ]) {
      expect((await create(body)).status, JSON.stringify(body)).toBe(400)
    }
    const id = await folder('F')
    const patch = (body: object) => send(context, owner, 'patch', `/api/pages/${id}`, body)

    expect((await patch({ icon: 'inconnue' })).status).toBe(400)
    expect((await patch({})).status).toBe(400)
    expect((await patch({ icon: 'bug', iconColor: 'danger' })).body).toMatchObject({
      icon: 'bug',
      iconColor: 'danger',
    })
    expect((await patch({ icon: null, iconColor: null })).body).toMatchObject({
      icon: null,
      iconColor: null,
    })
  })

  it("un dossier ne reçoit pas de contenu à la création, et ne s'ouvre ni en co-édition ni par ses routes de contenu", async () => {
    expect(
      (
        await create({
          title: 'D',
          kind: 'folder',
          content: { type: 'doc', content: [{ type: 'paragraph' }] },
        })
      ).status,
    ).toBe(400)
    const id = await folder('Sans contenu')
    const routes = [
      [
        'put',
        `/api/pages/${id}/content`,
        { content: { type: 'doc', content: [{ type: 'paragraph' }] } },
      ],
      ['post', `/api/pages/${id}/collab-ticket`, {}],
      ['get', `/api/pages/${id}/versions`],
      ['post', `/api/pages/${id}/versions`, {}],
      ['get', `/api/pages/${id}/comments`],
      [
        'post',
        `/api/pages/${id}/comments`,
        {
          body: {
            type: 'doc',
            content: [{ type: 'paragraph', content: [{ type: 'text', text: 'x' }] }],
          },
        },
      ],
      ['get', `/api/pages/${id}/attachments`],
      ['get', `/api/pages/${id}/export.md`],
    ] as const
    for (const [method, path, body] of routes) {
      const response = await send(context, owner, method, path, body)
      expect(response.status, `${method} ${path}`).toBe(409)
      expect(response.body.reason, `${method} ${path}`).toBe('page_is_folder')
    }
    expect(await context.prisma.pageYdoc.count({ where: { pageId: id } })).toBe(0)
  })

  it('une page vide devient un dossier et redevient une page ; une page avec du contenu ne le devient pas', async () => {
    const empty = await create({ title: 'Vide' })
    const toFolder = await send(context, owner, 'patch', `/api/pages/${empty.body.id}`, {
      kind: 'folder',
    })
    expect(toFolder.body.kind).toBe('folder')
    const back = await send(context, owner, 'patch', `/api/pages/${empty.body.id}`, {
      kind: 'page',
    })
    expect(back.body.kind).toBe('page')

    const full = await create({
      title: 'Pleine',
      content: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Du texte' }] }],
      },
    })
    const refused = await send(context, owner, 'patch', `/api/pages/${full.body.id}`, {
      kind: 'folder',
    })
    expect(refused.status).toBe(409)
    expect(refused.body.reason).toBe('page_not_empty')
    expect((await send(context, owner, 'get', `/api/pages/${full.body.id}`)).body.kind).toBe('page')
    expect(
      (await send(context, viewer, 'patch', `/api/pages/${empty.body.id}`, { kind: 'folder' }))
        .status,
    ).toBe(403)
  })

  it("un dossier et une page ont des enfants, l'arbre et la liste portent le genre et l'icône", async () => {
    const id = await folder('Racine du dossier')
    const child = await create({ title: 'Enfant', parentId: id, icon: 'book' })
    const sub = await folder('Sous-dossier', id)

    const tree = await send(context, viewer, 'get', `/api/spaces/${spaceId}/pages`)
    expect(tree.body.pages.find((node: { id: string }) => node.id === id)).toMatchObject({
      kind: 'folder',
      icon: null,
    })
    const listing = await send(context, viewer, 'get', `/api/pages/${id}/listing`)
    expect(listing.status).toBe(200)
    expect(listing.body.truncated).toBe(false)
    expect(listing.body.items.map((item: { id: string }) => item.id)).toEqual([child.body.id, sub])
    expect(listing.body.items[0]).toMatchObject({
      kind: 'page',
      icon: 'book',
      hasChildren: false,
      lastEditor: { displayName: expect.any(String) },
    })
    const root = await send(context, viewer, 'get', `/api/spaces/${spaceId}/listing`)
    expect(root.body.items.some((item: { id: string }) => item.id === id)).toBe(true)
  })

  it('la liste est bornée et ne montre que les pages vivantes', async () => {
    const id = await folder('Bornée')
    const kept = await create({ title: 'Gardée', parentId: id })
    const gone = await create({ title: 'Archivée', parentId: id })
    await send(context, owner, 'post', `/api/pages/${gone.body.id}/archive`, {})

    const listing = await send(context, owner, 'get', `/api/pages/${id}/listing`)
    expect(listing.body.items.map((item: { id: string }) => item.id)).toEqual([kept.body.id])
  })

  it("le titre d'un dossier se cherche et ressort comme un dossier", async () => {
    await folder('Quarantainehall')
    const found = await send(context, viewer, 'get', '/api/search?kind=page&q=Quarantainehall')

    expect(found.status).toBe(200)
    expect(found.body.results[0]).toMatchObject({
      kind: 'page',
      pageKind: 'folder',
      title: 'Quarantainehall',
      excerpt: null,
    })
  })

  it("la résolution des références rend le genre et l'icône des cibles lisibles", async () => {
    const id = await create({
      title: 'Cible icône',
      kind: 'folder',
      icon: 'globe',
      iconColor: 'info',
    })
    const resolved = await send(context, viewer, 'post', '/api/references/resolve', {
      ids: [id.body.id],
    })

    expect(resolved.body.resolved[0]).toMatchObject({
      kind: 'page',
      pageKind: 'folder',
      icon: 'globe',
      iconColor: 'info',
    })
  })

  it("un dossier n'émet aucun événement de webhook, une page en émet", async () => {
    const emitted: string[] = []
    const { DomainEvents } = await import('../../src/domain-events/domain-events.service.js')
    const events = context.app.get(DomainEvents)
    const original = events.emit.bind(events)
    events.emit = (event: Parameters<typeof original>[0]) => {
      emitted.push(event.name)

      return original(event)
    }
    try {
      await folder('Silencieux')
      expect(emitted).toEqual([])
      await create({ title: 'Bruyante' })
      expect(emitted).toEqual(['page.created'])
    } finally {
      events.emit = original
    }
  })

  it('un dossier est une cible valable des références et de « mentionné dans »', async () => {
    const target = await folder('Cible de référence')
    const source = await create({
      title: 'Cite un dossier',
      content: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'pageRef', attrs: { pageId: target } }] }],
      },
    })

    const mentioned = await send(context, viewer, 'get', `/api/pages/${target}/mentioned-in`)
    expect(mentioned.status).toBe(200)
    expect(mentioned.body.items).toEqual([
      expect.objectContaining({ kind: 'page', id: source.body.id, pageKind: 'page' }),
    ])
    const cited = await send(context, viewer, 'get', `/api/pages/${source.body.id}/references`)
    expect(cited.body.items).toEqual([expect.objectContaining({ id: target, pageKind: 'folder' })])
  })
})
