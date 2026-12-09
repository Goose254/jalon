import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { joinSpace, newPage, newSpace, purgeSpaces, restrict, user } from '../support/documents.js'
import { person, purgePeople, send } from '../support/people.js'
import type { Person } from '../support/people.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@page-md-import.example.test'
const KEY = 'PMI'

type Node = { type: string; text?: string; content?: Node[]; marks?: unknown[]; attrs?: object }

/** Les textes du document, à plat, dans l'ordre. */
const textsOf = (node: Node): string[] => [
  ...(node.text === undefined ? [] : [node.text]),
  ...(node.content ?? []).flatMap(textsOf),
]

describe('import de fichiers Markdown par la création de page', () => {
  let context: AccountsContext
  let owner: Person
  let member: Person
  let viewer: Person
  let outsider: Person
  let spaceId: string

  beforeAll(async () => {
    context = await createAccountsApp()
    owner = await person(context, `owner${SUFFIX}`)
    member = await person(context, `member${SUFFIX}`)
    viewer = await person(context, `viewer${SUFFIX}`)
    outsider = await person(context, `outsider${SUFFIX}`)
    spaceId = (await newSpace(context, KEY, owner)).id
    await joinSpace(context, member, 'space-member', spaceId)
    await joinSpace(context, viewer, 'space-viewer', spaceId)
  })

  afterAll(async () => {
    await purgeSpaces(context, [KEY])
    await purgePeople(context, SUFFIX)
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  const importAs = (who: Person, body: object) =>
    send(context, who, 'post', `/api/spaces/${spaceId}/pages`, body)

  it('crée la page sous son parent, convertit le corps et émet page.created', async () => {
    const folder = await newPage(context, spaceId, 'Dossier', null, owner)
    const markdown =
      '---\ntitle: Notes\nauthor: Alice\n---\n# Notes\n\n## Partie\n\n- [x] fait\n- [ ] reste\n\n```ts\nconst a = 1\n```\n'

    const created = await importAs(member, { title: 'Notes', parentId: folder, markdown })

    expect(created.status).toBe(201)
    expect(created.body).toMatchObject({ title: 'Notes', parentId: folder })
    const content = created.body.content as Node
    expect(content.content?.map((node) => node.type)).toEqual(['heading', 'taskList', 'codeBlock'])
    expect(content.content?.[2]?.attrs).toEqual({ language: 'ts' })
    expect(JSON.stringify(content)).not.toContain('author')
    expect(textsOf(content)).not.toContain('Notes')
    const events = await context.prisma.domainEventOutbox.findMany({
      where: { payload: { path: ['pageId'], equals: created.body.id } },
    })
    // Le contenu de départ s'écrit après la création, comme pour toute page créée avec son contenu.
    expect(events.map((event) => event.name)).toEqual(['page.created', 'page.updated'])
  })

  it('crée une page vide quand le fichier ne porte que son titre, et admet un titre déjà pris', async () => {
    const first = await importAs(member, { title: 'Doublon', markdown: '# Doublon\n' })
    const second = await importAs(member, { title: 'Doublon', markdown: 'Texte' })

    expect(first.status).toBe(201)
    expect(second.status).toBe(201)
    expect(second.body.id).not.toBe(first.body.id)
    expect(second.body.title).toBe('Doublon')
  })

  it('garde le HTML comme texte et retire les liens javascript:', async () => {
    const markdown =
      '<script>alert(1)</script>\n\nUn <b>gras</b> [piège](javascript:alert(1)) et [sûr](https://example.com).\n\n![image](images/schema.png)\n'

    const created = await importAs(member, { title: 'Sûreté', markdown })

    expect(created.status).toBe(201)
    const json = JSON.stringify(created.body.content)
    expect(textsOf(created.body.content as Node)).toContain('<script>alert(1)</script>')
    expect(json).not.toContain('javascript:')
    expect(json).toContain('https://example.com')
    expect(json).not.toContain('"type":"image"')
    expect(json).not.toContain('images/schema.png')
  })

  it('refuse un texte binaire, trop long, un corps vide, et le Markdown avec un contenu ou un dossier', async () => {
    const binary = await importAs(member, { title: 'Binaire', markdown: 'PNG\u0000\u0001data' })
    const long = await importAs(member, { title: 'Long', markdown: 'x'.repeat(400_001) })
    const empty = await importAs(member, { title: 'Vide', markdown: '' })
    const both = await importAs(member, {
      title: 'Les deux',
      markdown: 'a',
      content: { type: 'doc', content: [{ type: 'paragraph' }] },
    })
    const folder = await importAs(member, { title: 'Dossier', kind: 'folder', markdown: 'a' })

    expect(binary.status).toBe(400)
    expect(long.status).toBe(413)
    expect(empty.status).toBe(400)
    expect(both.status).toBe(400)
    expect(folder.status).toBe(400)
  })

  it('refuse un document converti qui dépasse les bornes d un contenu de page', async () => {
    const markdown = Array.from({ length: 18_000 }, () => '- a').join('\n')

    const created = await importAs(member, { title: 'Trop gros', markdown })

    expect(created.status).toBe(400)
  })

  it("le fichier exporté d'une page, réimporté, redonne son titre et son contenu", async () => {
    const source = await newPage(context, spaceId, 'Aller-retour', null, owner)
    const content = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Étapes' }] },
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'gras', marks: [{ type: 'bold' }] },
            { type: 'text', text: ' et ' },
            {
              type: 'text',
              text: 'lien',
              marks: [{ type: 'link', attrs: { href: 'https://example.com/a' } }],
            },
          ],
        },
        {
          type: 'taskList',
          content: [
            {
              type: 'taskItem',
              attrs: { checked: true },
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'fait' }] }],
            },
          ],
        },
        { type: 'codeBlock', attrs: { language: 'sh' }, content: [{ type: 'text', text: 'ls' }] },
      ],
    }
    await send(context, owner, 'put', `/api/pages/${source}/content`, { content })
    const original = (await send(context, owner, 'get', `/api/pages/${source}`)).body.content
    const file = (await send(context, owner, 'get', `/api/pages/${source}/export.md`)).text

    const copy = await importAs(owner, { title: 'Aller-retour', markdown: file })

    expect(copy.status).toBe(201)
    expect(copy.body.content).toEqual(original)
  })

  it('refuse un lecteur, une personne hors de l espace et un parent restreint', async () => {
    const parent = await newPage(context, spaceId, 'Réservé', null, owner)
    await restrict(context, owner, parent, 'edit', [user(owner)])
    const hidden = await newPage(context, spaceId, 'Caché', null, owner)
    await restrict(context, owner, hidden, 'view', [user(owner)])
    const body = { title: 'Importée', markdown: '# Importée\n\nTexte' }

    expect((await importAs(viewer, body)).status).toBe(403)
    expect((await importAs(outsider, body)).status).toBe(404)
    expect((await importAs(member, { ...body, parentId: parent })).status).toBe(403)
    expect((await importAs(member, { ...body, parentId: hidden })).status).toBe(404)
    expect((await importAs(owner, { ...body, parentId: parent })).status).toBe(201)
  })
})
