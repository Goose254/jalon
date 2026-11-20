import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { startCollabWorld } from '../support/collab-world.js'
import type { CollabWorld } from '../support/collab-world.js'
import { clearStoredFiles, pngBytes, textDoc, upload } from '../support/content.js'
import { joinSpace, newSpace, restrict, user } from '../support/documents.js'
import { person, send } from '../support/people.js'
import type { Person } from '../support/people.js'

const SUFFIX = '@page-organise.example.test'
const SPACE_KEYS = ['ORGT', 'ORGV', 'ORGH', 'ORGA'] as const

const withImage = (attachmentId: string): object => ({
  type: 'doc',
  content: [
    { type: 'paragraph', content: [{ type: 'text', text: 'avec image' }] },
    { type: 'image', attrs: { attachmentId, alt: 'schéma', width: null } },
  ],
})

describe('organiser les pages : copie, déplacement entre espaces, tri', () => {
  let world: CollabWorld
  let target: string
  let viewOnly: string
  let foreign: string
  let archived: string
  let foreigner: Person

  beforeAll(async () => {
    world = await startCollabWorld('ORG', SUFFIX)
    foreigner = await person(world.context, `foreigner${SUFFIX}`)
    target = (await newSpace(world.context, 'ORGT', world.owner)).id
    viewOnly = (await newSpace(world.context, 'ORGV', foreigner)).id
    await joinSpace(world.context, world.owner, 'space-viewer', viewOnly)
    foreign = (await newSpace(world.context, 'ORGH', foreigner)).id
    archived = (await newSpace(world.context, 'ORGA', world.owner)).id
    await send(world.context, world.owner, 'post', `/api/spaces/${archived}/archive`, {})
  })

  afterAll(async () => {
    await world.context.prisma.space.deleteMany({ where: { key: { in: [...SPACE_KEYS] } } })
    await world.cleanup()
    await clearStoredFiles()
  })

  afterEach(async () => {
    await world.closeClients()
  })

  const api = (
    who: Person,
    method: 'get' | 'post' | 'put' | 'patch',
    path: string,
    body?: object,
  ) => send(world.context, who, method, path, body)
  const duplicate = (who: Person, page: string) =>
    api(who, 'post', `/api/pages/${page}/duplicate`, {})
  const move = (who: Person, page: string, body: object) =>
    api(who, 'post', `/api/pages/${page}/move`, body)
  const titles = async (who: Person, path: string): Promise<string[]> =>
    (await api(who, 'get', path)).body.items.map((item: { title: string }) => item.title)

  describe('copie', () => {
    it("copie le contenu, l'icône et les pièces jointes, juste après l'original, sans commentaires ni versions", async () => {
      const page = await world.newPage('Original')
      const next = await world.newPage('Suivante')
      await api(world.owner, 'patch', `/api/pages/${page}`, { icon: 'book', iconColor: 'info' })
      const file = await upload(world.context, world.editor, `/api/pages/${page}/attachments`, {
        content: pngBytes('copie'),
        filename: 'photo.png',
      })
      await api(world.editor, 'put', `/api/pages/${page}/content`, {
        content: withImage(file.body.id),
      })
      await api(world.editor, 'post', `/api/pages/${page}/comments`, { body: textDoc('un avis') })
      await api(world.owner, 'post', `/api/pages/${page}/versions`, { label: 'v1' })

      const copied = await duplicate(world.editor, page)

      expect(copied.status).toBe(201)
      expect(copied.body).toMatchObject({
        title: 'Copie de Original',
        icon: 'book',
        iconColor: 'info',
        kind: 'page',
        parentId: null,
        spaceId: world.spaceId,
      })
      const copy = copied.body.id as string
      const order = (
        await api(world.editor, 'get', `/api/spaces/${world.spaceId}/listing`)
      ).body.items.map((item: { id: string }) => item.id)
      expect(order.indexOf(copy)).toBe(order.indexOf(page) + 1)
      expect(order.indexOf(next)).toBe(order.indexOf(copy) + 1)
      const attachments = (await api(world.editor, 'get', `/api/pages/${copy}/attachments`)).body
        .attachments
      expect(attachments).toHaveLength(1)
      expect(attachments[0].id).not.toBe(file.body.id)
      expect(copied.body.content.content[1].attrs.attachmentId).toBe(attachments[0].id)
      const image = await api(
        world.editor,
        'get',
        `/api/pages/${copy}/attachments/${attachments[0].id}/image`,
      )
      expect(image.status).toBe(200)
      expect((await api(world.editor, 'get', `/api/pages/${copy}/comments`)).body.comments).toEqual(
        [],
      )
      expect((await api(world.editor, 'get', `/api/pages/${copy}/versions`)).body.versions).toEqual(
        [],
      )
      // L'original garde ses pièces jointes, ses commentaires et ses versions.
      expect(
        (await api(world.editor, 'get', `/api/pages/${page}/attachments`)).body.attachments,
      ).toHaveLength(1)
      expect(
        (await api(world.editor, 'get', `/api/pages/${page}/comments`)).body.comments,
      ).toHaveLength(1)
    })

    it('exige de lire la source et de pouvoir créer à sa place ; refuse un dossier et un espace archivé', async () => {
      const page = await world.newPage('Source protégée')
      const folder = await world.newPage('Un dossier')
      await api(world.owner, 'patch', `/api/pages/${folder}`, { kind: 'folder' })

      expect((await duplicate(world.reader, page)).status).toBe(403)
      expect((await duplicate(world.outsider, page)).status).toBe(404)
      expect((await duplicate(world.editor, folder)).status).toBe(409)
      expect((await duplicate(world.editor, '00000000-0000-7000-8000-000000000009')).status).toBe(
        404,
      )
    })

    it("une page cachée à l'appelant répond comme une page inconnue ; la copie ne reprend pas les restrictions propres de la source", async () => {
      const secret = await world.newPage('Secrète')
      await restrict(world.context, world.owner, secret, 'view', [user(world.owner)])

      expect((await duplicate(world.editor, secret)).status).toBe(404)
      const copied = await duplicate(world.owner, secret)

      expect(copied.status).toBe(201)
      expect(copied.body.viewRestricted).toBe(false)
      expect(
        (await api(world.owner, 'get', `/api/pages/${copied.body.id}/restrictions`)).body.view.own,
      ).toBeNull()
    })

    it('sous un parent restreint, la copie prend la restriction de sa place', async () => {
      const parent = await world.newPage('Parent restreint')
      const child = await world.newPage('Enfant', parent)
      await restrict(world.context, world.owner, parent, 'view', [
        user(world.owner),
        user(world.editor),
      ])

      const copied = await duplicate(world.editor, child)

      expect(copied.status).toBe(201)
      expect(copied.body.viewRestricted).toBe(true)
      expect(copied.body.parentId).toBe(parent)
      expect((await api(world.reader, 'get', `/api/pages/${copied.body.id}`)).status).toBe(404)
    })
  })

  describe('déplacement vers un autre espace', () => {
    it('emporte le sous-arbre, les pièces jointes, les commentaires, les versions et les références', async () => {
      const page = await world.newPage('À déplacer')
      const child = await world.newPage('Sous-page', page)
      const citing = await world.newPage('Cite la page')
      const file = await upload(world.context, world.owner, `/api/pages/${child}/attachments`, {
        content: pngBytes('voyage'),
        filename: 'voyage.png',
      })
      await api(world.owner, 'put', `/api/pages/${child}/content`, {
        content: withImage(file.body.id),
      })
      await api(world.owner, 'post', `/api/pages/${page}/comments`, { body: textDoc('reste là') })
      await api(world.owner, 'post', `/api/pages/${page}/versions`, { label: 'avant' })
      await api(world.owner, 'put', `/api/pages/${citing}/content`, {
        content: {
          type: 'doc',
          content: [{ type: 'paragraph', content: [{ type: 'pageRef', attrs: { pageId: page } }] }],
        },
      })

      const moved = await move(world.owner, page, { parentId: null, spaceId: target })

      expect(moved.status).toBe(200)
      expect(moved.body).toMatchObject({ id: page, spaceId: target, parentId: null })
      expect((await api(world.owner, 'get', `/api/pages/${child}`)).body).toMatchObject({
        spaceId: target,
        parentId: page,
      })
      const image = await api(
        world.owner,
        'get',
        `/api/pages/${child}/attachments/${file.body.id}/image`,
      )
      expect(image.status).toBe(200)
      expect(
        (await api(world.owner, 'get', `/api/pages/${page}/comments`)).body.comments,
      ).toHaveLength(1)
      expect(
        (await api(world.owner, 'get', `/api/pages/${page}/versions`)).body.versions,
      ).toHaveLength(1)
      const mentioned = await api(world.owner, 'get', `/api/pages/${page}/mentioned-in`)
      expect(mentioned.body.items.map((item: { id: string }) => item.id)).toEqual([citing])
      const tree = await api(world.owner, 'get', `/api/spaces/${target}/pages`)
      expect(tree.body.pages.map((node: { id: string }) => node.id)).toEqual([page, child])
      const source = await api(world.owner, 'get', `/api/spaces/${world.spaceId}/pages`)
      expect(source.body.pages.map((node: { id: string }) => node.id)).not.toContain(page)
    })

    it("se place parmi les pages du parent choisi dans l'espace de destination", async () => {
      const page = await world.newPage('Sous un parent')
      const parent = (
        await api(world.owner, 'post', `/api/spaces/${target}/pages`, {
          title: 'Parent de destination',
        })
      ).body.id as string

      const moved = await move(world.owner, page, { parentId: parent, spaceId: target, at: 'top' })

      expect(moved.status).toBe(200)
      expect(moved.body).toMatchObject({ spaceId: target, parentId: parent })
    })

    it('un espace caché répond 404, un espace lu sans le droit de créer 403, un espace archivé 409', async () => {
      const page = await world.newPage('Refusée')

      expect((await move(world.owner, page, { parentId: null, spaceId: foreign })).status).toBe(404)
      expect((await move(world.owner, page, { parentId: null, spaceId: viewOnly })).status).toBe(
        403,
      )
      expect((await move(world.owner, page, { parentId: null, spaceId: archived })).status).toBe(
        409,
      )
      expect(
        (
          await move(world.owner, page, {
            parentId: null,
            spaceId: '00000000-0000-7000-8000-000000000009',
          })
        ).status,
      ).toBe(404)
      expect((await api(world.owner, 'get', `/api/pages/${page}`)).body.spaceId).toBe(world.spaceId)
    })

    it('demande de pouvoir supprimer la page : un éditeur qui ne peut pas la supprimer reçoit 403', async () => {
      await joinSpace(world.context, world.editor, 'space-member', target)
      const page = await world.newPage('Sans droit de suppression')

      expect((await move(world.editor, page, { parentId: null, spaceId: target })).status).toBe(403)
    })

    it("refuse un parent qui n'est pas dans l'espace de destination", async () => {
      const page = await world.newPage('Mauvais parent')
      const other = await world.newPage('Parent du même espace')

      expect((await move(world.owner, page, { parentId: other, spaceId: target })).status).toBe(400)
    })

    it("un sous-arbre qui garde une page cachée ou protégée est refusé comme l'archivage", async () => {
      const page = await world.newPage('Sous-arbre gardé')
      const hidden = await world.newPage('Enfant caché', page)
      const locked = await world.newPage('Enfant verrouillé', page)
      await restrict(world.context, world.owner, hidden, 'view', [
        user(world.owner),
        user(world.editor),
      ])
      // La restriction ne garde que l'éditeur : seule la base peut retirer l'auteur d'une liste de lecture.
      await world.context.prisma.pageRestriction.deleteMany({
        where: { pageId: hidden, principalId: world.owner.id },
      })
      await restrict(world.context, world.owner, locked, 'edit', [
        user(world.owner),
        user(world.editor),
      ])
      await world.context.prisma.pageRestriction.deleteMany({
        where: { pageId: locked, principalId: world.owner.id },
      })

      const refused = await move(world.owner, page, { parentId: null, spaceId: target })

      expect(refused.status).toBe(409)
      expect(refused.body.reason).toBe('page_subtree_protected')
      expect((await api(world.owner, 'get', `/api/pages/${page}`)).body.spaceId).toBe(world.spaceId)
    })

    it('les restrictions propres suivent la page ; celles que la page hérite de son ancien parent se lèvent seulement sur accord', async () => {
      const parent = await world.newPage('Ancien parent restreint')
      const page = await world.newPage('Page restreinte', parent)
      await restrict(world.context, world.owner, parent, 'view', [
        user(world.owner),
        user(world.editor),
      ])
      await restrict(world.context, world.owner, page, 'edit', [user(world.owner)])

      const refused = await move(world.owner, page, { parentId: null, spaceId: target })
      expect(refused.status).toBe(409)
      expect(refused.body.reason).toBe('page_restriction_lost')

      const accepted = await move(world.owner, page, {
        parentId: null,
        spaceId: target,
        releaseInherited: true,
      })
      expect(accepted.status).toBe(200)
      const restrictions = await api(world.owner, 'get', `/api/pages/${page}/restrictions`)
      expect(restrictions.body.edit.own).toEqual([expect.objectContaining({ id: world.owner.id })])
      expect(restrictions.body.view.inheritedFrom).toEqual([])
    })

    it('ferme la co-édition de qui ne lit plus la page dans son nouvel espace', async () => {
      const page = await world.newPage('Édition en cours')
      const editing = await world.connect(world.reader, { pageId: page })

      const moved = await move(world.owner, page, { parentId: null, spaceId: target })

      expect(moved.status).toBe(200)
      await editing.closedPromise
      expect(editing.closed?.code).toBe(4403)
    })
  })

  describe("tri de la liste d'un dossier", () => {
    it('trie par titre, par dernière modification ou par place choisie, dans les deux sens', async () => {
      const folder = await world.newPage('Dossier trié')
      await api(world.owner, 'patch', `/api/pages/${folder}`, { kind: 'folder' })
      const b = await world.newPage('beta', folder)
      await world.newPage('Alpha', folder)
      await world.newPage('Gamma', folder)
      await api(world.owner, 'patch', `/api/pages/${b}`, { title: 'beta (modifiée)' })
      const list = `/api/pages/${folder}/listing`

      expect(await titles(world.owner, list)).toEqual(['beta (modifiée)', 'Alpha', 'Gamma'])
      expect(await titles(world.owner, `${list}?sort=title`)).toEqual([
        'Alpha',
        'beta (modifiée)',
        'Gamma',
      ])
      expect(await titles(world.owner, `${list}?sort=title&order=desc`)).toEqual([
        'Gamma',
        'beta (modifiée)',
        'Alpha',
      ])
      expect((await titles(world.owner, `${list}?sort=updated&order=desc`))[0]).toBe(
        'beta (modifiée)',
      )
      expect(await titles(world.owner, `${list}?sort=manual&order=desc`)).toEqual([
        'Gamma',
        'Alpha',
        'beta (modifiée)',
      ])
      expect((await api(world.owner, 'get', `${list}?sort=poids`)).status).toBe(400)
      expect((await api(world.owner, 'get', `${list}?tri=titre`)).status).toBe(400)
    })

    it("ne montre pas les pages cachées, quel que soit l'ordre", async () => {
      const folder = await world.newPage('Dossier avec une page cachée')
      await api(world.owner, 'patch', `/api/pages/${folder}`, { kind: 'folder' })
      const hidden = await world.newPage('Zzz cachée', folder)
      await world.newPage('Visible', folder)
      await restrict(world.context, world.owner, hidden, 'view', [user(world.owner)])

      expect(
        await titles(world.editor, `/api/pages/${folder}/listing?sort=title&order=desc`),
      ).toEqual(['Visible'])
    })
  })
})
