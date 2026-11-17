import { COLLAB_CLOSE } from '@jalon/shared'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import * as Y from 'yjs'

import { CollabServer } from '../../src/collab/collab.server.js'
import { attemptUpgrade, until } from '../support/collab-client.js'
import { startCollabWorld } from '../support/collab-world.js'
import type { CollabWorld } from '../support/collab-world.js'

const OVERRIDES = {
  COLLAB_MAX_UPDATE_BYTES: '4096',
  COLLAB_MAX_DOCUMENT_BYTES: '20000',
  COLLAB_MAX_OPEN_DOCUMENTS: '2',
  COLLAB_UPGRADES_PER_USER: '6',
  COLLAB_UPGRADES_PER_ADDRESS: '20',
} as const

describe('co-édition : plafonds et limites de débit', () => {
  let world: CollabWorld
  const saved: Record<string, string | undefined> = {}

  beforeAll(async () => {
    for (const [name, value] of Object.entries(OVERRIDES)) {
      saved[name] = process.env[name]
      process.env[name] = value
    }
    world = await startCollabWorld('CLL', '@collab-limits.example.test')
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

  const resetRateLimits = async (): Promise<void> => {
    const keys = await world.context.valkey.client.keys('jalon:rl:*')
    if (keys.length > 0) {
      await world.context.valkey.client.del(...keys)
    }
  }

  it("ferme la connexion en 4413 quand une mise à jour dépasse le plafond, sans l'appliquer", async () => {
    const page = await world.newPage('Mise à jour trop grosse')
    const watcher = await world.connect(world.owner, { pageId: page })
    const writer = await world.connect(world.editor, { pageId: page })
    writer.doc.getText('junk').insert(0, 'x'.repeat(6000))

    const closed = await Promise.race([writer.closedPromise, until(() => false, 3000)])

    expect(closed).toMatchObject({ code: COLLAB_CLOSE.tooLarge })
    expect(watcher.doc.getText('junk').toString()).toBe('')
  })

  it("ferme la connexion en 4413 quand l'état du document dépasserait le plafond, et le garde sous celui-ci", async () => {
    const page = await world.newPage('Document trop gros')
    const writer = await world.connect(world.editor, { pageId: page })
    const watcher = await world.connect(world.owner, { pageId: page })
    for (let index = 0; index < 12 && writer.closed === null; index += 1) {
      writer.doc.getText(`part${index}`).insert(0, `${index}`.repeat(3000))
      await until(() => writer.statuses.length > index || writer.closed !== null, 300)
    }
    await until(() => writer.closed !== null, 3000)

    expect(writer.closed?.code).toBe(COLLAB_CLOSE.tooLarge)
    const server = world.context.app.get(CollabServer)
    const document = server.hocuspocus.documents.get(page)
    expect(Y.encodeStateAsUpdate(document as Y.Doc).byteLength).toBeLessThanOrEqual(20000)
    expect(watcher.closed).toBeNull()
  })

  it('refuse une page de plus quand le plafond de pages ouvertes est atteint, puis la rouvre après un départ', async () => {
    const [first, second, third] = [
      await world.newPage('Ouverte 1'),
      await world.newPage('Ouverte 2'),
      await world.newPage('Ouverte 3'),
    ]
    const server = world.context.app.get(CollabServer)
    // Les pages des essais précédents ne sont déchargées qu'une fois leurs connexions fermées.
    await until(() => server.hocuspocus.getDocumentsCount() === 0, 3000)
    const opened = [
      await world.connect(world.owner, { pageId: first }),
      await world.connect(world.owner, { pageId: second }),
    ]
    const refused = await world.open(world.owner, { pageId: third })

    expect((await refused.closedPromise).code).toBe(COLLAB_CLOSE.busy)
    expect(refused.scope).toBeNull()
    await opened[0]?.close()
    await until(() => !server.hocuspocus.documents.has(first))
    const accepted = await world.connect(world.owner, { pageId: third })
    expect(accepted.scope).toBe('read-write')
    expect(server.hocuspocus.getDocumentsCount()).toBeLessThanOrEqual(2)
  })

  it('limite les ouvertures par compte et par adresse avec un 429, avant toute WebSocket', async () => {
    await resetRateLimits()
    const perUser: (number | 'opened')[] = []
    for (let index = 0; index < 9; index += 1) {
      perUser.push(await attemptUpgrade({ port: world.port, cookie: world.reader.cookie }))
    }

    expect(perUser.slice(0, 6).every((status) => status === 'opened')).toBe(true)
    expect(perUser.slice(6)).toEqual([429, 429, 429])
    await resetRateLimits()
    const anonymous: (number | 'opened')[] = []
    for (let index = 0; index < 24; index += 1) {
      anonymous.push(await attemptUpgrade({ port: world.port }))
    }

    expect(anonymous.slice(0, 20).every((status) => status === 401)).toBe(true)
    expect(anonymous.slice(20)).toEqual([429, 429, 429, 429])
    await resetRateLimits()
  })
})
