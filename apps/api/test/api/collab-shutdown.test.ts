import { Redis } from 'ioredis'
import pg from 'pg'
import { describe, expect, it } from 'vitest'

import { until } from '../support/collab-client.js'
import { startCollabWorld } from '../support/collab-world.js'
import { flushTestValkey } from '../support/valkey-test.js'

describe('co-édition : arrêt propre', () => {
  it("enregistre les changements en attente et ferme les sockets en 1001, sans attendre le délai d'enregistrement", async () => {
    // Un délai d'enregistrement long : seul l'arrêt peut avoir écrit le contenu.
    const previous = process.env['COLLAB_STORE_DELAY_MS']
    process.env['COLLAB_STORE_DELAY_MS'] = '60000'
    const world = await startCollabWorld('CLS', '@collab-shutdown.example.test')
    if (previous === undefined) {
      delete process.env['COLLAB_STORE_DELAY_MS']
    } else {
      process.env['COLLAB_STORE_DELAY_MS'] = previous
    }
    const client = await world.connect(world.owner)
    client.setParagraphs("écrit juste avant l'arrêt")
    await until(() => client.statuses.includes(true))

    const before = await world.context.prisma.page.findUniqueOrThrow({
      where: { id: world.pageId },
    })
    expect(before.contentText).toBe('')
    const started = Date.now()
    await world.context.app.close()
    const elapsed = Date.now() - started

    expect(client.closed?.code).toBe(1001)
    expect(elapsed).toBeLessThan(5000)
    const direct = new pg.Client({ connectionString: process.env['DATABASE_URL'] })
    await direct.connect()
    try {
      const rows = await direct.query('SELECT content_text FROM page WHERE id = $1', [world.pageId])
      expect(rows.rows[0]?.content_text).toBe("écrit juste avant l'arrêt")
      await direct.query('DELETE FROM space WHERE id = $1', [world.spaceId])
      await direct.query('DELETE FROM "user" WHERE email LIKE $1', [
        '%@collab-shutdown.example.test',
      ])
    } finally {
      await direct.end()
    }
    const valkey = new Redis(process.env['VALKEY_URL'] ?? '')
    try {
      await flushTestValkey(valkey)
    } finally {
      valkey.disconnect()
    }
  })
})
