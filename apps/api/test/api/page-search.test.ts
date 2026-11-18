import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { grantSpaceRole } from '../support/authz.js'
import { textDoc } from '../support/content.js'
import { joinSpace, newPage, newSpace, purgeSpaces, restrict, user } from '../support/documents.js'
import { person, purgePeople, send, withInstanceRole } from '../support/people.js'
import type { Person } from '../support/people.js'
import { createIssue, purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@page-search.example.test'
const SPACE_KEY = 'PSR'
const PROJECT_KEY = 'PSP'

type Hit = {
  kind: string
  id?: string
  key?: string
  title: string
  excerpt: { text: string } | null
  spaceKey?: string
}

describe('recherche : les pages joignent les tickets', () => {
  let context: AccountsContext
  let world: TicketWorld
  let owner: Person
  let member: Person
  let memberB: Person
  let viewer: Person
  let outsider: Person
  let instanceAdmin: Person
  let spaceId: string

  beforeAll(async () => {
    context = await createAccountsApp()
    world = await seedTicketWorld(context, SUFFIX, PROJECT_KEY)
    owner = await person(context, `owner.s${SUFFIX}`)
    member = await person(context, `member.s${SUFFIX}`)
    memberB = await person(context, `memberb.s${SUFFIX}`)
    viewer = await person(context, `viewer.s${SUFFIX}`)
    outsider = await person(context, `stranger.s${SUFFIX}`)
    instanceAdmin = await withInstanceRole(context, `root.s${SUFFIX}`, 'instance-admin')
    spaceId = (await newSpace(context, SPACE_KEY, owner)).id
    await joinSpace(context, member, 'space-member', spaceId)
    await joinSpace(context, memberB, 'space-member', spaceId)
    await joinSpace(context, viewer, 'space-viewer', spaceId)
  })

  afterAll(async () => {
    await purgeSpaces(context, [SPACE_KEY])
    await purgeTickets(context, SUFFIX, [PROJECT_KEY])
    await purgePeople(context, SUFFIX)
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  const find = async (who: Person, q: string, kind = 'page'): Promise<Hit[]> => {
    const response = await send(
      context,
      who,
      'get',
      `/api/search?q=${encodeURIComponent(q)}&kind=${kind}`,
    )
    expect(response.status).toBe(200)

    return response.body.results
  }
  const titles = (hits: Hit[]): string[] => hits.map((hit) => hit.title).sort()
  const write = (page: string, text: string) =>
    send(context, member, 'put', `/api/pages/${page}/content`, { content: textDoc(text) })

  it('trouve une page par son titre, son texte et ses commentaires, sans tenir compte des accents ni des formes', async () => {
    const page = await newPage(context, spaceId, 'Procédure déploiement', null, owner)
    await write(page, 'Les migrations tournent avant la mise en production')
    await send(context, member, 'post', `/api/pages/${page}/comments`, {
      body: textDoc('Penser à la sauvegarde nocturne'),
    })

    for (const [term, expected] of [
      ['procedure deploiement', 'Procédure déploiement'],
      ['migration', 'Procédure déploiement'],
      ['sauvegardes', 'Procédure déploiement'],
    ] as const) {
      const hits = await find(viewer, term)
      expect(titles(hits), term).toContain(expected)
    }
    const [hit] = await find(viewer, 'migrations')
    expect(hit).toMatchObject({ kind: 'page', id: page, spaceKey: SPACE_KEY })
    expect(hit?.excerpt?.text).toContain('migrations')
  })

  it("l'index suit les modifications : nouveau texte, titre changé, commentaire retiré", async () => {
    const page = await newPage(context, spaceId, 'Brouillon initial', null, owner)
    await write(page, 'premier jet sur les licornes')
    expect(titles(await find(viewer, 'licornes'))).toEqual(['Brouillon initial'])

    await write(page, 'second jet sur les dragons')
    await send(context, owner, 'patch', `/api/pages/${page}`, { title: 'Bestiaire' })
    const comment = await send(context, member, 'post', `/api/pages/${page}/comments`, {
      body: textDoc('une remarque sur les phoenix'),
    })

    expect(await find(viewer, 'licornes')).toEqual([])
    expect(titles(await find(viewer, 'dragons'))).toEqual(['Bestiaire'])
    expect(titles(await find(viewer, 'phoenix'))).toEqual(['Bestiaire'])
    await send(context, member, 'delete', `/api/pages/${page}/comments/${comment.body.id}`)
    expect(await find(viewer, 'phoenix')).toEqual([])
    expect(await find(viewer, 'brouillon')).toEqual([])
  })

  it("un espace illisible n'apparaît pas ; une page archivée disparaît et revient à la restauration", async () => {
    const page = await newPage(context, spaceId, 'Archivage zébré', null, owner)
    await write(page, 'contenu zébré unique')
    expect(titles(await find(outsider, 'zébré'))).toEqual([])
    expect(titles(await find(world.member, 'zébré'))).toEqual([])
    expect(titles(await find(viewer, 'zébré'))).toEqual(['Archivage zébré'])

    await send(context, owner, 'post', `/api/pages/${page}/archive`, {})
    expect(await find(viewer, 'zébré')).toEqual([])
    await send(context, owner, 'post', `/api/pages/${page}/restore`, {})
    expect(titles(await find(viewer, 'zébré'))).toEqual(['Archivage zébré'])

    await send(context, owner, 'post', `/api/spaces/${spaceId}/archive`)
    try {
      expect(titles(await find(viewer, 'zébré'))).toEqual(['Archivage zébré'])
    } finally {
      await send(context, owner, 'post', `/api/spaces/${spaceId}/restore`)
    }
  })

  describe("une restriction ajoutée après l'indexation cache la page tout de suite", () => {
    it("pour qui n'est pas sur la liste, administrateur de l'instance compris : ni résultat, ni extrait", async () => {
      const parent = await newPage(context, spaceId, 'Dossier confidentiel', null, owner)
      const child = await newPage(context, spaceId, 'Sous-page confidentielle', parent, owner)
      await write(parent, 'secret du dossier ambroisie')
      await write(child, 'secret de la sous-page ambroisie')
      await grantSpaceRole(
        context.prisma,
        { type: 'user', id: instanceAdmin.id },
        'space-admin',
        spaceId,
      )
      await context.valkey.client.incr('jalon:authz:version')
      for (const who of [viewer, memberB, member, instanceAdmin]) {
        expect(titles(await find(who, 'ambroisie')), who.email).toHaveLength(2)
      }

      expect(
        (await restrict(context, owner, parent, 'view', [user(owner), user(member)])).status,
      ).toBe(200)

      for (const who of [viewer, memberB, instanceAdmin, outsider]) {
        for (const kind of ['page', 'all']) {
          const hits = await find(who, 'ambroisie', kind)
          expect(hits, `${who.email} ${kind}`).toEqual([])
          expect(JSON.stringify(hits)).not.toMatch(/ambroisie|confidentiel/)
        }
      }
      for (const who of [member, owner]) {
        expect(titles(await find(who, 'ambroisie'))).toHaveLength(2)
      }
      await send(context, owner, 'delete', `/api/pages/${parent}/restrictions/view`)
      expect(titles(await find(memberB, 'ambroisie'))).toHaveLength(2)
    })

    it('une restriction posée par un groupe ou sur le seul enfant cache cette page seule', async () => {
      const group = await context.prisma.group.create({ data: { name: 'suite-search-readers' } })
      await context.prisma.groupMember.create({ data: { groupId: group.id, userId: memberB.id } })
      const page = await newPage(context, spaceId, 'Page de groupe', null, owner)
      const other = await newPage(context, spaceId, 'Page libre de groupe', null, owner)
      await write(page, 'mot rare capucine')
      await write(other, 'mot rare capucine')

      await restrict(context, owner, page, 'view', [user(owner), { type: 'group', id: group.id }])

      expect(titles(await find(memberB, 'capucine'))).toHaveLength(2)
      expect(titles(await find(member, 'capucine'))).toEqual(['Page libre de groupe'])
      await context.prisma.group.delete({ where: { id: group.id } })
    })
  })

  describe('un seul champ de recherche pour les tickets et les pages', () => {
    it("`kind` choisit les tickets (par défaut, forme inchangée), les pages ou les deux, chaque résultat disant ce qu'il est", async () => {
      await createIssue(context, world, world.member, { title: 'Ticket sur le cormoran' })
      const page = await newPage(context, spaceId, 'Page cormoran', null, owner)
      await write(page, 'le cormoran plonge')
      await joinSpace(context, world.member, 'space-viewer', spaceId)

      const byDefault = await send(context, world.member, 'get', '/api/search?q=cormoran')
      const issues = await find(world.member, 'cormoran', 'issue')
      const pages = await find(world.member, 'cormoran', 'page')
      const both = await find(world.member, 'cormoran', 'all')

      expect(byDefault.body.results).toEqual(issues)
      expect(issues.map((hit) => hit.kind)).toEqual(['issue'])
      expect(issues[0]).toMatchObject({ key: `${PROJECT_KEY}-1`, number: 1 })
      expect(pages).toHaveLength(1)
      expect(pages[0]).toMatchObject({ kind: 'page', title: 'Page cormoran', spaceKey: SPACE_KEY })
      expect(both.map((hit) => hit.kind).sort()).toEqual(['issue', 'page'])
      const invalid = await send(context, world.member, 'get', '/api/search?q=cormoran&kind=autre')
      expect(invalid.status).toBe(400)
    })

    it("la base de connaissances d'un projet se cherche avec le projet", async () => {
      const kb = (
        await context.prisma.space.findUniqueOrThrow({ where: { projectId: world.projectId } })
      ).id
      const page = await newPage(context, kb, 'Guide du projet', null, world.member)
      await send(context, world.member, 'put', `/api/pages/${page}/content`, {
        content: textDoc('procédure du projet éphémère'),
      })

      expect(titles(await find(world.viewer, 'ephemere'))).toEqual(['Guide du projet'])
      expect(await find(outsider, 'ephemere')).toEqual([])
    })
  })
})
