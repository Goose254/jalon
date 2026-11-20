import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import {
  UNKNOWN,
  joinSpace,
  newPage,
  newSpace,
  purgeSpaces,
  restrict,
  user,
} from '../support/documents.js'
import { person, purgePeople, send } from '../support/people.js'
import type { Person } from '../support/people.js'
import { createIssue, purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@page-references.example.test'
const PROJECT_KEY = 'PRF'
const SPACE_KEY = 'PRS'

const paragraph = (...inline: object[]): object => ({ type: 'paragraph', content: inline })
const issueRef = (key: string): object => ({ type: 'issueRef', attrs: { key } })
const pageRef = (pageId: string): object => ({ type: 'pageRef', attrs: { pageId } })
const text = (value: string): object => ({ type: 'text', text: value })
const doc = (...blocks: object[]): object => ({ type: 'doc', content: blocks })

type Item = { kind: string; id: string; title: string; key?: string; spaceKey?: string }

describe('références entre pages et tickets', () => {
  let context: AccountsContext
  let world: TicketWorld
  let kb: string
  let standalone: string
  let issueId: string
  let sOwner: Person

  beforeAll(async () => {
    context = await createAccountsApp()
    world = await seedTicketWorld(context, SUFFIX, PROJECT_KEY)
    kb = (await context.prisma.space.findUniqueOrThrow({ where: { projectId: world.projectId } }))
      .id
    sOwner = await person(context, `sowner${SUFFIX}`)
    standalone = (await newSpace(context, SPACE_KEY, sOwner)).id
    await joinSpace(context, world.viewer, 'space-viewer', standalone)
    const created = await createIssue(context, world, world.member)
    issueId = created.body.id as string
  })

  afterAll(async () => {
    await purgeSpaces(context, [SPACE_KEY])
    await purgeTickets(context, SUFFIX, [PROJECT_KEY])
    await purgePeople(context, SUFFIX)
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  const write = (who: Person, page: string, content: object) =>
    send(context, who, 'put', `/api/pages/${page}/content`, { content })
  const items = async (who: Person, path: string): Promise<Item[]> =>
    (await send(context, who, 'get', path)).body.items
  const ids = (list: Item[]): string[] => list.map((item) => item.id).sort()
  const refRows = (kind: 'page' | 'issue', id: string) =>
    context.prisma.contentReference.findMany({ where: { sourceKind: kind, sourceId: id } })

  it('une page cite des tickets et des pages ; la citation se lit dans les deux sens', async () => {
    const target = await newPage(context, kb, 'Cible', null, world.member)
    const source = await newPage(context, kb, 'Source', null, world.member)

    const saved = await write(
      world.member,
      source,
      doc(paragraph(text('voir '), issueRef('PRF-1'), text(' et '), pageRef(target))),
    )

    expect(saved.status).toBe(200)
    const cited = await items(world.viewer, `/api/pages/${source}/references`)
    expect(cited).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: 'issue', id: issueId, key: 'PRF-1' }),
        expect.objectContaining({
          kind: 'page',
          id: target,
          title: 'Cible',
          spaceKey: PROJECT_KEY,
        }),
      ]),
    )
    expect(cited).toHaveLength(2)
    expect(ids(await items(world.viewer, `/api/pages/${target}/mentioned-in`))).toEqual([source])
    expect(ids(await items(world.viewer, `${world.base}/issues/1/mentioned-in`))).toContain(source)
  })

  it('la citation suit le contenu : retirer la référence, la remplacer ou supprimer la page la fait disparaître', async () => {
    const target = await newPage(context, kb, 'Cible suivie', null, world.member)
    const source = await newPage(context, kb, 'Source suivie', null, world.member)
    await write(world.member, source, doc(paragraph(pageRef(target))))
    expect(await refRows('page', source)).toHaveLength(1)

    await write(world.member, source, doc(paragraph(text('plus de lien'))))
    expect(await refRows('page', source)).toEqual([])
    expect(await items(world.viewer, `/api/pages/${target}/mentioned-in`)).toEqual([])

    await write(world.member, source, doc(paragraph(pageRef(target), pageRef(target))))
    expect(await refRows('page', source)).toHaveLength(1)
    await context.prisma.page.delete({ where: { id: target } })
    expect(await refRows('page', source)).toEqual([])
  })

  it('un ticket cité par un autre ticket, dans la description ou un commentaire, est enregistré et suit les modifications', async () => {
    const second = await createIssue(context, world, world.member, {
      title: 'Second',
      description: doc(paragraph(issueRef('PRF-1'))),
    })
    const id = second.body.id as string
    expect((await refRows('issue', id)).map((row) => row.targetId)).toEqual([issueId])

    const edited = await send(context, world.member, 'patch', `${world.base}/issues/2`, {
      description: doc(paragraph(text('sans référence'))),
      version: second.body.version,
    })
    expect(edited.status).toBe(200)
    expect(await refRows('issue', id)).toEqual([])

    const comment = await send(context, world.member, 'post', `${world.base}/issues/2/comments`, {
      body: doc(paragraph(issueRef('PRF-1'))),
    })
    expect(await refRows('issue', id)).toHaveLength(1)
    await send(
      context,
      world.member,
      'delete',
      `${world.base}/issues/2/comments/${comment.body.id}`,
    )
    expect(await refRows('issue', id)).toEqual([])
  })

  it('une page cachée est absente des listes de qui ne la lit pas, sans trace dans le nombre', async () => {
    const open = await newPage(context, kb, 'Page ouverte', null, world.member)
    const secret = await newPage(context, kb, 'Page secrète', null, world.member)
    const secretStandalone = await newPage(context, standalone, 'Autre espace', null, sOwner)
    const link = doc(paragraph(issueRef('PRF-1'), pageRef(open), pageRef(secret)))
    await write(world.member, open, doc(paragraph(issueRef('PRF-1'))))
    await write(world.member, secret, link)
    await write(sOwner, secretStandalone, doc(paragraph(issueRef('PRF-1'), pageRef(secret))))

    const before = await items(world.otherMember, `${world.base}/issues/1/mentioned-in`)
    expect(ids(before)).toEqual(expect.arrayContaining([open, secret]))
    expect(ids(before)).not.toContain(secretStandalone)

    await restrict(context, world.admin, secret, 'view', [user(world.member), user(world.admin)])
    const viewerSees = await items(world.viewer, `${world.base}/issues/1/mentioned-in`)
    const memberSees = await items(world.member, `${world.base}/issues/1/mentioned-in`)
    expect(ids(viewerSees)).toContain(open)
    expect(ids(viewerSees)).not.toContain(secret)
    expect(ids(memberSees)).toContain(secret)
    expect(ids(await items(world.viewer, `/api/pages/${open}/mentioned-in`))).not.toContain(secret)
    expect(ids(await items(world.member, `/api/pages/${open}/mentioned-in`))).toContain(secret)
    expect(
      (await send(context, world.viewer, 'get', `/api/pages/${secret}/references`)).status,
    ).toBe(404)
    // Un lecteur de l'espace autonome lit la page qui cite, pas la page cachée qu'elle cite.
    const asSpaceViewer = await items(world.viewer, `/api/pages/${secretStandalone}/references`)
    expect(ids(asSpaceViewer)).toContain(issueId)
    expect(ids(asSpaceViewer)).not.toContain(secret)
  })

  it('un ticket cite une page dans sa description ou un commentaire ; la citation se lit dans les deux sens et respecte la visibilité', async () => {
    const open = await newPage(context, kb, 'Page citée', null, world.member)
    const secret = await newPage(context, kb, 'Page citée cachée', null, world.member)
    const created = await createIssue(context, world, world.member, {
      title: 'Cite des pages',
      description: doc(paragraph(text('voir '), pageRef(open))),
    })
    expect(created.status).toBe(201)
    const number = created.body.number as number
    const posted = await send(
      context,
      world.member,
      'post',
      `${world.base}/issues/${number}/comments`,
      {
        body: doc(paragraph(pageRef(secret))),
      },
    )
    expect(posted.status).toBe(201)

    const mine = await items(world.member, `${world.base}/issues/${number}/references`)
    expect(ids(mine)).toEqual([open, secret].sort())
    expect(ids(await items(world.viewer, `/api/pages/${open}/mentioned-in`))).toContain(
      created.body.id,
    )

    await restrict(context, world.admin, secret, 'view', [user(world.member), user(world.admin)])
    expect(ids(await items(world.viewer, `${world.base}/issues/${number}/references`))).toEqual([
      open,
    ])
    expect(ids(await items(world.member, `${world.base}/issues/${number}/references`))).toContain(
      secret,
    )
    expect(
      (await send(context, world.viewer, 'get', `/api/pages/${secret}/mentioned-in`)).status,
    ).toBe(404)
  })

  it('refuse une description de ticket qui porte une table, mais accepte une référence de page', async () => {
    const target = await newPage(context, kb, 'Cible acceptée', null, world.member)
    const withTable = await createIssue(context, world, world.member, {
      title: 'Avec tableau',
      description: doc({ type: 'table', content: [] }),
    })
    const withRef = await createIssue(context, world, world.member, {
      title: 'Avec référence',
      description: doc(paragraph(pageRef(target))),
    })

    expect(withTable.status).toBe(400)
    expect(withRef.status).toBe(201)
  })

  describe('POST /api/references/resolve', () => {
    const resolve = (who: Person, body: object) =>
      send(context, who, 'post', '/api/references/resolve', body)

    it('ne donne titre et adresse que des cibles lisibles ; une cible cachée et une cible inconnue ne se distinguent pas', async () => {
      const visible = await newPage(context, kb, 'Visible', null, world.member)
      const hidden = await newPage(context, kb, 'Cachée', null, world.member)
      await restrict(context, world.admin, hidden, 'view', [user(world.member), user(world.admin)])
      const archived = await newPage(context, kb, 'Archivée', null, world.member)
      await send(context, world.admin, 'post', `/api/pages/${archived}/archive`, {})
      const alone = await newPage(context, standalone, 'Isolée', null, sOwner)

      const response = await resolve(world.viewer, {
        ids: [visible, hidden, archived, UNKNOWN, issueId],
        keys: ['PRF-1', 'ZZZ-9'],
      })
      const asOwner = await resolve(sOwner, { ids: [visible, alone] })

      expect(response.status).toBe(200)
      expect(response.body.resolved).toEqual(
        expect.arrayContaining([
          {
            kind: 'page',
            id: visible,
            title: 'Visible',
            pageKind: 'page',
            icon: null,
            iconColor: null,
            spaceId: kb,
            spaceKey: PROJECT_KEY,
          },
          expect.objectContaining({ kind: 'issue', id: issueId, key: 'PRF-1', number: 1 }),
        ]),
      )
      expect(response.body.resolved).toHaveLength(2)
      expect(JSON.stringify(response.body)).not.toMatch(/Cachée|Archivée/)
      expect(asOwner.body.resolved).toEqual([
        {
          kind: 'page',
          id: alone,
          title: 'Isolée',
          pageKind: 'page',
          icon: null,
          iconColor: null,
          spaceId: standalone,
          spaceKey: SPACE_KEY,
        },
      ])
    })

    it('exige une session, au moins un identifiant ou une clé, et borne la taille', async () => {
      const empty = await resolve(world.viewer, {})
      const bad = await resolve(world.viewer, { ids: ['pas-un-identifiant'] })
      const many = await resolve(world.viewer, { ids: Array.from({ length: 101 }, () => UNKNOWN) })

      expect([empty.status, bad.status, many.status]).toEqual([400, 400, 400])
    })
  })
})
