import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { until } from '../support/collab-client.js'
import { startCollabWorld } from '../support/collab-world.js'
import type { CollabWorld } from '../support/collab-world.js'
import { clearStoredFiles, pngBytes, upload } from '../support/content.js'
import { UNKNOWN } from '../support/documents.js'
import { send } from '../support/people.js'

const SUFFIX = '@collab-content.example.test'

const doc = (...texts: string[]): object => ({
  type: 'doc',
  content: texts.map((text) => ({ type: 'paragraph', content: [{ type: 'text', text }] })),
})

describe('contenu des pages : routes REST et document collaboratif', () => {
  let world: CollabWorld

  beforeAll(async () => {
    world = await startCollabWorld('CLK', SUFFIX)
  })

  afterAll(async () => {
    await clearStoredFiles()
    await world.cleanup()
  })

  const put = (who: typeof world.owner, page: string, body: object) =>
    send(world.context, who, 'put', `/api/pages/${page}/content`, body)

  it("PUT remplace le contenu d'une page fermée et GET le rend", async () => {
    const page = await world.newPage('Écriture REST')
    const response = await put(world.editor, page, { content: doc('depuis REST') })
    const read = await send(world.context, world.reader, 'get', `/api/pages/${page}`)
    const stored = await world.context.prisma.page.findUniqueOrThrow({ where: { id: page } })

    expect(response.status).toBe(200)
    expect(response.body.content).toEqual(doc('depuis REST'))
    expect(read.body.content).toEqual(doc('depuis REST'))
    expect(read.body.contentFlagged).toBe(false)
    expect(stored.contentText).toBe('depuis REST')
    expect(stored.lastEditorId).toBe(world.editor.id)
    expect(await world.context.prisma.pageYdoc.count({ where: { pageId: page } })).toBe(1)
  })

  it('PUT atteint un éditeur ouvert et ne perd pas la frappe qui le précède', async () => {
    const page = await world.newPage('Écriture pendant edition')
    const open = await world.connect(world.owner, { pageId: page })
    const other = await world.connect(world.reader, { pageId: page })

    const response = await put(world.editor, page, { content: doc('serveur', 'deux') })

    expect(response.status).toBe(200)
    await until(() => open.paragraphs().join('|') === 'serveur|deux')
    expect(open.paragraphs()).toEqual(['serveur', 'deux'])
    expect(other.paragraphs()).toEqual(['serveur', 'deux'])
    open.setParagraphs('serveur', 'deux', 'trois')
    await until(() => other.paragraphs().length === 3)
    await open.close()
    await other.close()
    await until(
      async () =>
        (await world.context.prisma.page.findUniqueOrThrow({ where: { id: page } })).contentText ===
        'serveur\ndeux\ntrois',
    )
    const stored = await world.context.prisma.page.findUniqueOrThrow({ where: { id: page } })
    expect(stored.contentText).toBe('serveur\ndeux\ntrois')
  })

  it('PUT refuse un document invalide en 400 et ne touche pas au contenu', async () => {
    const page = await world.newPage('Écriture invalide')
    await put(world.owner, page, { content: doc('avant') })
    const unknownNode = await put(world.owner, page, {
      content: { type: 'doc', content: [{ type: 'script' }] },
    })
    const ticketOnly = await put(world.owner, page, { content: doc('x'), extra: true })
    const image = await put(world.owner, page, {
      content: {
        type: 'doc',
        content: [{ type: 'image', attrs: { attachmentId: 'https://example.com/a.png' } }],
      },
    })
    const missing = await put(world.owner, page, {})
    const read = await send(world.context, world.owner, 'get', `/api/pages/${page}`)

    expect([unknownNode.status, ticketOnly.status, image.status, missing.status]).toEqual([
      400, 400, 400, 400,
    ])
    expect(read.body.content).toEqual(doc('avant'))
  })

  it('PUT accepte les nœuds de page : tableau, image, encadré, référence', async () => {
    const page = await world.newPage('Nœuds de page')
    const image = await upload(world.context, world.owner, `/api/pages/${page}/attachments`, {
      content: pngBytes(),
      filename: 'schema.png',
    })
    const content = {
      type: 'doc',
      content: [
        {
          type: 'table',
          content: [
            {
              type: 'tableRow',
              content: [
                {
                  type: 'tableHeader',
                  attrs: { colspan: 1, rowspan: 1, colwidth: null },
                  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Nom' }] }],
                },
              ],
            },
          ],
        },
        {
          type: 'image',
          attrs: { attachmentId: image.body.id as string, alt: 'schéma', width: null },
        },
        { type: 'callout', attrs: { kind: 'info' }, content: [{ type: 'paragraph' }] },
        { type: 'paragraph', content: [{ type: 'pageRef', attrs: { pageId: page } }] },
      ],
    }

    const response = await put(world.owner, page, { content })

    expect(response.status).toBe(200)
    expect(response.body.content).toEqual(content)
  })

  it('PUT suit les règles habituelles : 403 pour un lecteur, 404 pour une page cachée, inconnue ou archivée', async () => {
    const page = await world.newPage('Droits')
    const archived = await world.newPage('Droits archivée')
    await send(world.context, world.owner, 'post', `/api/pages/${archived}/archive`, {})

    const statuses = [
      (await put(world.reader, page, { content: doc('x') })).status,
      (await put(world.outsider, page, { content: doc('x') })).status,
      (await put(world.owner, UNKNOWN, { content: doc('x') })).status,
      (await put(world.owner, archived, { content: doc('x') })).status,
    ]

    expect(statuses).toEqual([403, 404, 404, 404])
  })

  it('PUT refuse en 409 quand la page a changé depuis la date lue, et accepte sinon', async () => {
    const page = await world.newPage('Concurrence')
    const first = await put(world.owner, page, { content: doc('un') })
    const stale = await put(world.owner, page, {
      content: doc('deux'),
      baseUpdatedAt: '2020-01-01T00:00:00.000Z',
    })
    const fresh = await put(world.owner, page, {
      content: doc('trois'),
      baseUpdatedAt: first.body.updatedAt,
    })

    expect(stale.status).toBe(409)
    expect(stale.body.reason).toBe('page_stale')
    expect(fresh.status).toBe(200)
    expect(fresh.body.content).toEqual(doc('trois'))
  })

  it("PUT respecte une restriction d'édition : un membre non listé est refusé, y compris sur une page ouverte", async () => {
    const page = await world.newPage('Édition restreinte REST')
    await send(world.context, world.owner, 'put', `/api/pages/${page}/restrictions/edit`, {
      principals: [{ type: 'user', id: world.owner.id }],
    })

    const refused = await put(world.editor, page, { content: doc('x') })
    const allowed = await put(world.owner, page, { content: doc('y') })

    expect(refused.status).toBe(403)
    expect(allowed.status).toBe(200)
  })

  it('crée une page avec son contenu de départ, par le même chemin', async () => {
    const created = await send(
      world.context,
      world.editor,
      'post',
      `/api/spaces/${world.spaceId}/pages`,
      {
        title: 'Avec contenu',
        content: doc('départ'),
      },
    )
    const invalid = await send(
      world.context,
      world.editor,
      'post',
      `/api/spaces/${world.spaceId}/pages`,
      {
        title: 'Contenu invalide',
        content: { type: 'doc', content: [{ type: 'script' }] },
      },
    )

    expect(created.status).toBe(201)
    expect(created.body.content).toEqual(doc('départ'))
    expect(invalid.status).toBe(400)
    const stored = await world.context.prisma.page.findUniqueOrThrow({
      where: { id: created.body.id },
    })
    expect(stored.contentText).toBe('départ')
    const ticket = await send(
      world.context,
      world.reader,
      'post',
      `/api/pages/${created.body.id}/collab-ticket`,
    )
    const client = await world.connect(world.reader, {
      pageId: created.body.id,
      ticket: ticket.body.ticket,
    })
    expect(client.paragraphs()).toEqual(['départ'])
  })

  it("une page jamais ouverte s'amorce depuis son contenu, et une seule fois", async () => {
    const page = await world.newPage('Amorçage')
    await world.context.prisma.page.update({
      where: { id: page },
      data: { contentJson: doc('ancien contenu') },
    })

    const first = await world.connect(world.owner, { pageId: page })
    expect(first.paragraphs()).toEqual(['ancien contenu'])
    await first.close()
    await until(() =>
      world.context.prisma.pageYdoc.count({ where: { pageId: page } }).then((n) => n === 1),
    )
    const second = await world.connect(world.reader, { pageId: page })

    expect(second.paragraphs()).toEqual(['ancien contenu'])
    expect(second.doc.getXmlFragment('default').length).toBe(1)
  })
})
