import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { mentionDoc, textDoc } from '../support/content.js'
import { newSpace, purgeSpaces } from '../support/documents.js'
import { person, purgePeople, send, withInstanceRole } from '../support/people.js'
import type { Person } from '../support/people.js'
import {
  grantToServiceAccount,
  issueToken,
  purgeServiceAccounts,
  seedServiceAccount,
  v1,
} from '../support/service-accounts.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@v1pages.example.test'
const SA_NAME = 'sa-test-pages'

const PAGE_KEYS = [
  'ancestors',
  'archivedAt',
  'author',
  'content',
  'createdAt',
  'editRestricted',
  'icon',
  'iconColor',
  'id',
  'kind',
  'lastEditor',
  'parentId',
  'permissions',
  'spaceId',
  'spaceKey',
  'title',
  'updatedAt',
]

describe('API publique : espaces et pages', () => {
  let context: AccountsContext
  let owner: Person
  let admin: Person
  let space: { id: string; key: string }
  let token: string
  let accountId: string

  const post = (path: string, body: object, headers: Record<string, string> = {}) => {
    const test = v1(context, 'post', path, token)
    for (const [name, value] of Object.entries(headers)) {
      test.set(name, value)
    }

    return test.send(body)
  }

  const newPage = async (
    title: string,
    extra: object = {},
  ): Promise<{ id: string; updatedAt: string }> => {
    const created = await post(`/spaces/${space.id}/pages`, { title, ...extra })
    expect(created.status).toBe(201)

    return created.body as { id: string; updatedAt: string }
  }

  beforeAll(async () => {
    context = await createAccountsApp()
    owner = await person(context, `owner${SUFFIX}`)
    admin = await withInstanceRole(context, `root${SUFFIX}`, 'instance-admin')
    space = await newSpace(context, 'V1PG', owner)
    accountId = await seedServiceAccount(context, admin.id, 'pages')
    await grantToServiceAccount(context, accountId, 'space-member', { spaceId: space.id })
    token = (await issueToken(context, admin.id, accountId)).token
  })

  afterAll(async () => {
    await purgeServiceAccounts(context)
    await purgeSpaces(context, ['V1PG'])
    await purgePeople(context, SUFFIX)
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  it('liste et lit les espaces lisibles par le jeton, sans champ interne', async () => {
    const listed = await v1(context, 'get', '/spaces', token)
    expect(listed.body.items.map((item: { key: string }) => item.key)).toEqual(['V1PG'])
    const read = await v1(context, 'get', `/spaces/${space.id}`, token)
    expect(read.status).toBe(200)
    expect(Object.keys(read.body).sort()).toEqual([
      'archivedAt',
      'createdAt',
      'description',
      'id',
      'key',
      'name',
      'permissions',
      'projectId',
    ])
    expect(read.body.permissions).toEqual(['page.comment', 'page.create', 'page.edit', 'page.read'])
    expect(
      (await v1(context, 'get', `/spaces/${'0'.repeat(8)}-0000-7000-8000-000000000001`, token))
        .status,
    ).toBe(404)
  })

  it('crée une page avec son contenu, lue en JSON ou en Markdown, le compte de service comme auteur', async () => {
    const created = await post(`/spaces/${space.id}/pages`, {
      title: "Page de l'API",
      content: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Bonjour' }] }],
      },
    })
    expect(created.status).toBe(201)
    expect(Object.keys(created.body).sort()).toEqual(PAGE_KEYS)
    expect(created.body).toMatchObject({
      title: "Page de l'API",
      author: { id: accountId, displayName: SA_NAME, kind: 'service_account' },
      lastEditor: { id: accountId, displayName: SA_NAME, kind: 'service_account' },
      spaceKey: 'V1PG',
      parentId: null,
    })
    expect(JSON.stringify(created.body.content)).toContain('Bonjour')

    const json = await v1(context, 'get', `/pages/${created.body.id}`, token)
    expect(json.status).toBe(200)
    expect(json.body.content).toEqual(created.body.content)
    const markdown = await v1(context, 'get', `/pages/${created.body.id}?format=markdown`, token)
    expect(markdown.status).toBe(200)
    expect(markdown.headers['content-type']).toContain('text/markdown')
    expect(markdown.text).toBe("# Page de l'API\n\nBonjour\n")
    expect((await v1(context, 'get', `/pages/${created.body.id}?format=pdf`, token)).status).toBe(
      400,
    )

    const versions = await send(context, owner, 'get', `/api/pages/${created.body.id}/versions`)
    expect(JSON.stringify(versions.body)).toContain(SA_NAME)
    expect(JSON.stringify(versions.body)).toContain('"kind":"service_account"')
    const internal = await send(context, owner, 'get', `/api/pages/${created.body.id}`)
    expect(internal.body).toMatchObject({
      author: { id: accountId, kind: 'service_account' },
      lastEditor: { id: accountId, kind: 'service_account' },
    })
  })

  it('range les pages en arbre : enfants, déplacement, titre, archivage et restauration', async () => {
    const root = await newPage('Racine')
    const child = await newPage('Enfant', { parentId: root.id })
    const other = await newPage('Autre racine')

    const tree = await v1(context, 'get', `/spaces/${space.id}/pages`, token)
    expect(tree.body.truncated).toBe(false)
    expect(tree.body.items.find((node: { id: string }) => node.id === child.id)).toMatchObject({
      parentId: root.id,
      title: 'Enfant',
    })
    const children = await v1(context, 'get', `/pages/${root.id}/children`, token)
    expect(children.body).toMatchObject({
      nextCursor: null,
      items: [{ id: child.id, hasChildren: false }],
    })

    const renamed = await v1(context, 'patch', `/pages/${child.id}`, token).send({
      title: 'Enfant renommé',
    })
    expect(renamed.body.title).toBe('Enfant renommé')
    const moved = await post(`/pages/${child.id}/move`, { parentId: other.id })
    expect(moved.status).toBe(200)
    expect(moved.body.parentId).toBe(other.id)
    expect((await post(`/pages/${other.id}/move`, { parentId: child.id })).body.error.reason).toBe(
      'page_cycle',
    )

    const refused = await post(`/pages/${root.id}/archive`, {})
    expect(refused.status).toBe(403)
  })

  it('crée et change un dossier avec son icône, refuse son contenu, et sa lecture rend un document vide', async () => {
    const created = await post(`/spaces/${space.id}/pages`, {
      title: 'Dossier v1',
      kind: 'folder',
      icon: 'rocket',
      iconColor: 'accent',
    })
    expect(created.status).toBe(201)
    expect(created.body).toMatchObject({ kind: 'folder', icon: 'rocket', iconColor: 'accent' })

    const changed = await v1(context, 'patch', `/pages/${created.body.id}`, token).send({
      icon: null,
      title: 'Renommé',
    })
    expect(changed.body).toMatchObject({ title: 'Renommé', icon: null, kind: 'folder' })

    const content = await v1(context, 'put', `/pages/${created.body.id}/content`, token).send({
      content: { type: 'doc', content: [{ type: 'paragraph' }] },
    })
    expect(content.status).toBe(409)
    expect(content.body.error.reason).toBe('page_is_folder')
    const markdown = await v1(context, 'get', `/pages/${created.body.id}?format=markdown`, token)
    expect(markdown.status).toBe(409)

    const tree = await v1(context, 'get', `/spaces/${space.id}/pages`, token)
    expect(
      tree.body.items.find((node: { id: string }) => node.id === created.body.id),
    ).toMatchObject({
      kind: 'folder',
      icon: null,
    })
  })

  it('remplace le contenu par le document collaboratif, refuse une base périmée et un document invalide', async () => {
    const page = await newPage('À réécrire')
    const content = {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Nouveau texte' }] }],
    }
    const written = await v1(context, 'put', `/pages/${page.id}/content`, token).send({
      content,
      baseUpdatedAt: page.updatedAt,
    })
    expect(written.status).toBe(200)
    expect(JSON.stringify(written.body.content)).toContain('Nouveau texte')
    expect(written.body.lastEditor).toMatchObject({ id: accountId })
    const stale = await v1(context, 'put', `/pages/${page.id}/content`, token).send({
      content,
      baseUpdatedAt: page.updatedAt,
    })
    expect(stale.status).toBe(409)
    expect(stale.body.error.reason).toBe('page_stale')
    expect(
      (
        await v1(context, 'put', `/pages/${page.id}/content`, token).send({
          content: { type: 'nope' },
        })
      ).status,
    ).toBe(400)
    expect(
      (await v1(context, 'put', `/pages/${page.id}/content`, token).send({ content, extra: true }))
        .status,
    ).toBe(400)
    const read = await v1(context, 'get', `/pages/${page.id}`, token)
    expect(JSON.stringify(read.body.content)).toContain('Nouveau texte')
  })

  it('archive et restaure avec les droits du compte, et commente avec les mentions', async () => {
    const admins = await seedServiceAccount(context, admin.id, 'pages-admin')
    await grantToServiceAccount(context, admins, 'space-admin', { spaceId: space.id })
    const adminToken = (await issueToken(context, admin.id, admins)).token
    const page = await newPage('À archiver')

    const archived = await v1(context, 'post', `/pages/${page.id}/archive`, adminToken).send({})
    expect(archived.status).toBe(200)
    expect(archived.body).toEqual({ archivedCount: 1 })
    expect((await v1(context, 'get', `/pages/${page.id}`, adminToken)).status).toBe(404)
    const restored = await v1(context, 'post', `/pages/${page.id}/restore`, adminToken).send({})
    expect(restored.status).toBe(200)
    expect(restored.body.archivedAt).toBeNull()

    const comment = await post(`/pages/${page.id}/comments`, {
      body: mentionDoc(owner.id, 'Proprio'),
    })
    expect(comment.status).toBe(201)
    expect(comment.body).toMatchObject({
      author: { id: accountId, displayName: SA_NAME, kind: 'service_account' },
      resolved: false,
      resolvedBy: null,
    })
    const listed = await v1(context, 'get', `/pages/${page.id}/comments`, token)
    expect(listed.body).toEqual({ items: [comment.body], nextCursor: null })
    expect(await context.prisma.pageNotification.count({ where: { recipientId: owner.id } })).toBe(
      1,
    )
    expect((await post(`/pages/${page.id}/comments`, { body: textDoc('') })).status).toBe(400)
  })

  it("honore Idempotency-Key à la création d'une page et d'un commentaire de page", async () => {
    const before = await context.prisma.page.count({ where: { spaceId: space.id } })
    const first = await post(
      `/spaces/${space.id}/pages`,
      { title: 'Idempotente' },
      { 'Idempotency-Key': 'page-1' },
    )
    const second = await post(
      `/spaces/${space.id}/pages`,
      { title: 'Idempotente' },
      { 'Idempotency-Key': 'page-1' },
    )
    expect(second.body).toEqual(first.body)
    expect(await context.prisma.page.count({ where: { spaceId: space.id } })).toBe(before + 1)
    const clash = await post(
      `/spaces/${space.id}/pages`,
      { title: 'Autre' },
      { 'Idempotency-Key': 'page-1' },
    )
    expect(clash.status).toBe(409)

    const body = { body: textDoc('Une fois') }
    const c1 = await post(`/pages/${first.body.id}/comments`, body, {
      'Idempotency-Key': 'comment-1',
    })
    const c2 = await post(`/pages/${first.body.id}/comments`, body, {
      'Idempotency-Key': 'comment-1',
    })
    expect(c2.body).toEqual(c1.body)
    expect(
      (await v1(context, 'get', `/pages/${first.body.id}/comments`, token)).body.items,
    ).toHaveLength(1)
  })
})
