import { COLLAB_CLOSE } from '@jalon/shared'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { startCollabWorld } from '../support/collab-world.js'
import type { CollabWorld } from '../support/collab-world.js'

const OVERRIDES = {
  COLLAB_MAX_OPEN_DOCUMENTS: '10',
  COLLAB_MAX_DOCUMENTS_PER_USER: '2',
} as const

describe('co-édition : plafond de pages ouvertes par compte', () => {
  let world: CollabWorld
  const saved: Record<string, string | undefined> = {}

  beforeAll(async () => {
    for (const [name, value] of Object.entries(OVERRIDES)) {
      saved[name] = process.env[name]
      process.env[name] = value
    }
    world = await startCollabWorld('CLU', '@collab-user-limit.example.test')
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

  it('refuse une page de plus à un compte au plafond, sans gêner un autre compte, puis la rouvre après un départ', async () => {
    const [first, second, third] = [
      await world.newPage('Ouverte 1'),
      await world.newPage('Ouverte 2'),
      await world.newPage('Ouverte 3'),
    ]
    const opened = [
      await world.connect(world.owner, { pageId: first }),
      await world.connect(world.owner, { pageId: second }),
    ]

    const refused = await world.open(world.owner, { pageId: third })
    const sameAgain = await world.connect(world.owner, { pageId: first })
    const other = await world.connect(world.editor, { pageId: third })

    expect((await refused.closedPromise).code).toBe(COLLAB_CLOSE.busy)
    expect(refused.scope).toBeNull()
    expect(sameAgain.scope).toBe('read-write')
    expect(other.scope).toBe('read-write')
    await opened[1]?.close()
    await sameAgain.close()
    await opened[0]?.close()
    await new Promise((resolve) => setTimeout(resolve, 300))
    const accepted = await world.connect(world.owner, { pageId: third })
    expect(accepted.scope).toBe('read-write')
  })
})
