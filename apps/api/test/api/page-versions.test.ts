import { COLLAB_RESTORED_SIGNAL } from '@jalon/shared'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { until } from '../support/collab-client.js'
import { startCollabWorld } from '../support/collab-world.js'
import type { CollabWorld } from '../support/collab-world.js'
import { NOT_FOUND, UNKNOWN } from '../support/documents.js'
import { send } from '../support/people.js'
import type { Person } from '../support/people.js'

const SUFFIX = '@page-versions.example.test'
const OVERRIDES = {
  COLLAB_STORE_DELAY_MS: '50',
  PAGE_VERSION_IDLE_MS: '700',
  PAGE_VERSION_MAX: '4',
} as const

const doc = (...texts: string[]): object => ({
  type: 'doc',
  content: texts.map((text) => ({ type: 'paragraph', content: [{ type: 'text', text }] })),
})

type Summary = {
  id: string
  sequence: number
  label: string | null
  origin: string
  author: { id: string } | null
  contributors: { id: string; displayName: string }[]
}

describe('historique des pages : versions, nom, reprise', () => {
  let world: CollabWorld
  const saved: Record<string, string | undefined> = {}

  beforeAll(async () => {
    for (const [name, value] of Object.entries(OVERRIDES)) {
      saved[name] = process.env[name]
      process.env[name] = value
    }
    world = await startCollabWorld('VSN', SUFFIX)
  })

  afterAll(async () => {
    await world.cleanup()
    for (const [name, value] of Object.entries(saved)) {
      if (value === undefined) {
        delete process.env[name]
      } else {
        process.env[name] = value
      }
    }
  })

  afterEach(async () => {
    await world.closeClients()
  })

  const list = async (page: string, who: Person = world.owner): Promise<Summary[]> =>
    (await send(world.context, who, 'get', `/api/pages/${page}/versions`)).body.versions
  const count = (page: string): Promise<number> =>
    world.context.prisma.pageVersion.count({ where: { pageId: page } })
  const post = (page: string, body: object = {}, who: Person = world.editor) =>
    send(world.context, who, 'post', `/api/pages/${page}/versions`, body)

  it('une version est prise quand le dernier éditeur part, avec ceux qui ont contribué', async () => {
    const page = await world.newPage('Départ du dernier éditeur')
    const owner = await world.connect(world.owner, { pageId: page })
    const editor = await world.connect(world.editor, { pageId: page })
    const reader = await world.connect(world.reader, { pageId: page })
    owner.setParagraphs('un')
    await until(() => owner.statuses.length > 0)
    editor.setParagraphs('un', 'deux')
    await until(() => editor.statuses.length > 0)

    await owner.close()
    await reader.close()
    expect(await count(page)).toBe(0)
    await editor.close()
    await until(async () => (await count(page)) === 1)

    const [version] = await list(page)
    expect(version).toMatchObject({ sequence: 1, origin: 'close', label: null })
    expect(version?.author?.id).toBe(world.editor.id)
    expect(version?.contributors.map((person) => person.id).sort()).toEqual(
      [world.owner.id, world.editor.id].sort(),
    )
  })

  it("rien n'est enregistré quand personne n'a modifié la page", async () => {
    const page = await world.newPage('Lecture seule')
    const first = await world.connect(world.owner, { pageId: page })
    first.setParagraphs('texte')
    await until(() => first.statuses.length > 0)
    await first.close()
    await until(async () => (await count(page)) === 1)

    const again = await world.connect(world.editor, { pageId: page })
    await again.close()
    await world.closeClients()
    const unchanged = await post(page)

    expect(await count(page)).toBe(1)
    expect(unchanged.status).toBe(200)
    expect(unchanged.body.created).toBe(false)
  })

  it("une page restée inactive après des modifications est enregistrée alors qu'elle reste ouverte", async () => {
    const page = await world.newPage('Inactivité')
    const open = await world.connect(world.owner, { pageId: page })
    open.setParagraphs('avant le silence')

    await until(async () => (await count(page)) === 1, 5000)

    expect((await list(page))[0]).toMatchObject({ origin: 'idle' })
    expect(open.closed).toBeNull()
    open.setParagraphs('après le silence')
    await until(() => open.statuses.length > 1)
    await open.close()
    await until(async () => (await count(page)) === 2)
    expect((await list(page))[0]).toMatchObject({ sequence: 2, origin: 'close' })
  })

  it("une version sur demande lit l'état courant, porte son nom, et un nom redonné va sur la dernière si rien n'a changé", async () => {
    const page = await world.newPage('Sur demande')
    const open = await world.connect(world.owner, { pageId: page })
    open.setParagraphs('en cours de frappe')
    await until(() => open.statuses.length > 0)

    const created = await post(page, { label: 'Avant relecture' })
    const again = await post(page, { label: 'Renommée' })
    const read = await send(
      world.context,
      world.reader,
      'get',
      `/api/pages/${page}/versions/${created.body.version.id}`,
    )

    expect(created.status).toBe(201)
    expect(created.body).toMatchObject({
      created: true,
      version: { sequence: 1, origin: 'manual' },
    })
    expect(created.body.version.author.id).toBe(world.editor.id)
    expect(again.status).toBe(200)
    expect(again.body.version).toMatchObject({ id: created.body.version.id, label: 'Renommée' })
    expect(read.status).toBe(200)
    expect(read.body.content).toEqual(doc('en cours de frappe'))
    expect(await count(page)).toBe(1)
  })

  it('le nom se pose, se retire et se valide ; un lecteur ne le change pas', async () => {
    const page = await world.newPage('Noms')
    await send(world.context, world.owner, 'put', `/api/pages/${page}/content`, {
      content: doc('v1'),
    })
    const { body } = await post(page)
    const path = `/api/pages/${page}/versions/${body.version.id}`

    const set = await send(world.context, world.editor, 'patch', path, { label: ' Jalon 1 ' })
    const cleared = await send(world.context, world.editor, 'patch', path, { label: null })
    const empty = await send(world.context, world.editor, 'patch', path, { label: '  ' })
    const forbidden = await send(world.context, world.reader, 'patch', path, { label: 'x' })
    const unknown = await send(
      world.context,
      world.editor,
      'patch',
      `/api/pages/${page}/versions/${UNKNOWN}`,
      {
        label: 'x',
      },
    )

    expect(set.body.label).toBe('Jalon 1')
    expect(cleared.body.label).toBeNull()
    expect([empty.status, forbidden.status, unknown.status]).toEqual([400, 403, 404])
  })

  it("l'historique se lit par pages, de la plus récente à la plus ancienne", async () => {
    const page = await world.newPage('Pagination')
    for (const text of ['a', 'b', 'c']) {
      await send(world.context, world.owner, 'put', `/api/pages/${page}/content`, {
        content: doc(text),
      })
      await until(async () => (await list(page)).length >= 1)
      await post(page)
    }
    await until(async () => (await count(page)) === 3)

    const first = await send(
      world.context,
      world.reader,
      'get',
      `/api/pages/${page}/versions?limit=2`,
    )
    const second = await send(
      world.context,
      world.reader,
      'get',
      `/api/pages/${page}/versions?limit=2&cursor=${first.body.nextCursor}`,
    )

    expect(first.body.versions.map((v: Summary) => v.sequence)).toEqual([3, 2])
    expect(first.body.nextCursor).toBe('2')
    expect(second.body.versions.map((v: Summary) => v.sequence)).toEqual([1])
    expect(second.body.nextCursor).toBeNull()
  })

  it('la reprise garde avant tout une version « avant reprise » et atteint les éditeurs ouverts', async () => {
    const page = await world.newPage('Reprise')
    const owner = await world.connect(world.owner, { pageId: page })
    const editor = await world.connect(world.editor, { pageId: page })
    owner.setParagraphs('premier état')
    await until(() => editor.paragraphs().join() === 'premier état')
    const v1 = await post(page, { label: 'v1' })
    editor.setParagraphs('second état', 'plus long')
    await until(() => owner.paragraphs().length === 2)
    await until(() => editor.statuses.length > 0)

    const restored = await send(
      world.context,
      world.owner,
      'post',
      `/api/pages/${page}/versions/${v1.body.version.id}/restore`,
    )

    expect(restored.status).toBe(200)
    expect(restored.body.content).toEqual(doc('premier état'))
    await until(
      () =>
        owner.paragraphs().join() === 'premier état' &&
        editor.paragraphs().join() === 'premier état',
    )
    expect(editor.paragraphs()).toEqual(['premier état'])
    // Chaque éditeur ouvert reçoit le signal de reprise, une fois, après le contenu.
    await until(() => owner.stateless.length > 0 && editor.stateless.length > 0)
    expect(owner.stateless).toEqual([COLLAB_RESTORED_SIGNAL])
    expect(editor.stateless).toEqual([COLLAB_RESTORED_SIGNAL])
    const versions = await list(page)
    expect(versions.map((version) => version.origin)).toEqual(['restore', 'manual'])
    const before = await send(
      world.context,
      world.owner,
      'get',
      `/api/pages/${page}/versions/${versions[0]?.id}`,
    )
    expect(before.body.content).toEqual(doc('second état', 'plus long'))
    expect(
      await world.context.prisma.auditEvent.count({
        where: { action: 'page.version_restore', targetId: page, actorId: world.owner.id },
      }),
    ).toBe(1)
    await world.closeClients()
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(await count(page)).toBe(2)
    const stored = await world.context.prisma.page.findUniqueOrThrow({ where: { id: page } })
    expect(stored.contentJson).toEqual(doc('premier état'))
  })

  it("une écriture ordinaire du contenu n'envoie pas le signal de reprise", async () => {
    const page = await world.newPage('Sans signal')
    const watcher = await world.connect(world.editor, { pageId: page })

    const put = await send(world.context, world.owner, 'put', `/api/pages/${page}/content`, {
      content: doc('écrit par la route'),
    })

    expect(put.status).toBe(200)
    await until(() => watcher.paragraphs().join() === 'écrit par la route')
    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(watcher.stateless).toEqual([])
  })

  it("la reprise d'une version inconnue, d'une autre page ou sans droit d'écriture est refusée", async () => {
    const page = await world.newPage('Refus de reprise')
    const other = await world.newPage('Autre page')
    await send(world.context, world.owner, 'put', `/api/pages/${other}/content`, {
      content: doc('x'),
    })
    const made = await post(other)
    const restore = (who: Person, target: string, id: string) =>
      send(world.context, who, 'post', `/api/pages/${target}/versions/${id}/restore`)

    const unknown = await restore(world.editor, page, UNKNOWN)
    const crossed = await restore(world.editor, page, made.body.version.id)
    const reader = await restore(world.reader, other, made.body.version.id)

    expect([unknown.status, crossed.status, reader.status]).toEqual([404, 404, 403])
    expect(unknown.body).toEqual(NOT_FOUND)
  })

  it('au-delà du plafond, les plus anciennes versions sans nom partent ; une version nommée reste', async () => {
    const page = await world.newPage('Plafond')
    let named = ''
    for (const [index, text] of ['1', '2', '3', '4', '5', '6'].entries()) {
      await send(world.context, world.owner, 'put', `/api/pages/${page}/content`, {
        content: doc(text),
      })
      await until(async () => (await count(page)) > 0 && (await lastSequence(page)) === index + 1)
      if (index === 0) {
        const first = (await list(page))[0] as Summary
        named = first.id
        await send(world.context, world.owner, 'patch', `/api/pages/${page}/versions/${named}`, {
          label: 'À garder',
        })
      }
    }

    const sequences = (await list(page)).map((version) => version.sequence).sort()

    expect(sequences).toEqual([1, 4, 5, 6])
  })

  const lastSequence = async (page: string): Promise<number> =>
    (
      await world.context.prisma.pageVersion.findFirst({
        where: { pageId: page },
        orderBy: { sequence: 'desc' },
      })
    )?.sequence ?? 0

  it("un espace archivé garde la lecture de l'historique et refuse le reste, jusqu'à sa restauration", async () => {
    const page = await world.newPage('Espace archivé')
    await send(world.context, world.owner, 'put', `/api/pages/${page}/content`, {
      content: doc('v'),
    })
    const made = await post(page)
    const base = `/api/pages/${page}/versions`
    await send(world.context, world.owner, 'post', `/api/spaces/${world.spaceId}/archive`)
    try {
      const reads = await send(world.context, world.reader, 'get', base)
      const attempts = await Promise.all([
        send(world.context, world.editor, 'post', base, {}),
        send(world.context, world.editor, 'patch', `${base}/${made.body.version.id}`, {
          label: 'x',
        }),
        send(world.context, world.editor, 'post', `${base}/${made.body.version.id}/restore`),
      ])

      expect(reads.status).toBe(200)
      expect(attempts.map((response) => response.status)).toEqual([409, 409, 409])
      expect(attempts[0]?.body).toMatchObject({ reason: 'space_archived' })
    } finally {
      await send(world.context, world.owner, 'post', `/api/spaces/${world.spaceId}/restore`)
    }
    expect((await post(page)).status).toBe(200)
  })
})
