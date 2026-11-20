import { COLLAB_CLOSE } from '@jalon/shared'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { hashToken } from '../../src/crypto/token.js'
import { forgedUpdate, sleep, until } from '../support/collab-client.js'
import type { CollabClient } from '../support/collab-client.js'
import { startCollabWorld } from '../support/collab-world.js'
import type { CollabWorld } from '../support/collab-world.js'
import { restrict, user } from '../support/documents.js'
import { send, withInstanceRole } from '../support/people.js'

const SUFFIX = '@collab-revoke.example.test'

/** La borne que les droits retirés ne doivent pas dépasser avant la fermeture de la connexion. */
const BOUND_MS = 2000

describe('co-édition : révocation en cours de session', () => {
  let world: CollabWorld

  beforeAll(async () => {
    world = await startCollabWorld('CLR', SUFFIX)
  })

  afterAll(async () => {
    await world.cleanup()
  })

  /** Attend la fermeture et renvoie son code et le temps écoulé depuis l'appel. */
  const closedWithin = async (client: CollabClient, action: () => Promise<unknown>) => {
    const start = Date.now()
    await action()
    await until(() => client.closed !== null, BOUND_MS + 1000)

    return { code: client.closed?.code, reason: client.closed?.reason, elapsed: Date.now() - start }
  }

  it("retirer l'accord de l'espace ferme la connexion en 4403 dans la borne", async () => {
    const page = await world.newPage('Accord')
    const leaver = await world.member('leaver', 'space-member')
    const client = await world.connect(leaver, { pageId: page })
    const binding = await world.context.prisma.roleBinding.findFirstOrThrow({
      where: { principalId: leaver.id, scopeId: world.spaceId },
    })

    const result = await closedWithin(client, () =>
      send(
        world.context,
        world.owner,
        'delete',
        `/api/spaces/${world.spaceId}/members/${binding.id}`,
      ),
    )

    expect(result.code).toBe(COLLAB_CLOSE.forbidden)
    expect(result.elapsed).toBeLessThan(BOUND_MS)
    const again = await send(world.context, leaver, 'post', `/api/pages/${page}/collab-ticket`)
    expect(again.status).toBe(404)
  })

  it('une restriction de lecture qui exclut le compte ferme sa connexion, pas celle des listés', async () => {
    const page = await world.newPage('Lecture restreinte')
    const reader = await world.connect(world.reader, { pageId: page })
    const owner = await world.connect(world.owner, { pageId: page })

    const result = await closedWithin(reader, () =>
      restrict(world.context, world.owner, page, 'view', [user(world.owner)]),
    )

    expect(result.code).toBe(COLLAB_CLOSE.forbidden)
    expect(result.elapsed).toBeLessThan(BOUND_MS)
    expect(owner.closed).toBeNull()
  })

  it("une restriction d'édition retire l'édition : fermeture 4409, puis reconnexion en lecture seule", async () => {
    const page = await world.newPage('Édition restreinte')
    const editor = await world.connect(world.editor, { pageId: page })
    const owner = await world.connect(world.owner, { pageId: page })

    const result = await closedWithin(editor, () =>
      restrict(world.context, world.owner, page, 'edit', [user(world.owner)]),
    )

    expect(result.code).toBe(COLLAB_CLOSE.readOnlyRequired)
    expect(result.elapsed).toBeLessThan(BOUND_MS)
    expect(owner.closed).toBeNull()
    const ticket = await send(
      world.context,
      world.editor,
      'post',
      `/api/pages/${page}/collab-ticket`,
    )
    expect(ticket.body.readOnly).toBe(true)
    const rejoined = await world.connect(world.editor, { pageId: page, ticket: ticket.body.ticket })
    expect(rejoined.scope).toBe('readonly')
  })

  it('la déconnexion ferme la connexion en 4401', async () => {
    const leaving = await world.member('logout', 'space-viewer')
    const client = await world.connect(leaving)

    const result = await closedWithin(client, () =>
      send(world.context, leaving, 'post', '/api/auth/logout'),
    )

    expect([result.code, result.reason]).toEqual([COLLAB_CLOSE.unauthenticated, expect.any(String)])
    expect(result.elapsed).toBeLessThan(BOUND_MS)
  })

  it('la désactivation du compte ferme ses connexions', async () => {
    const admin = await withInstanceRole(world.context, `admin${SUFFIX}`, 'instance-admin')
    const victim = await world.member('victim', 'space-member')
    const client = await world.connect(victim)

    const result = await closedWithin(client, () =>
      send(world.context, admin, 'post', `/api/admin/users/${victim.id}/deactivate`, {}),
    )

    expect([result.code, result.reason]).toEqual([COLLAB_CLOSE.unauthenticated, expect.any(String)])
    expect(result.elapsed).toBeLessThan(BOUND_MS)
  })

  it("une session qui expire d'elle-même est fermée à la réévaluation périodique", async () => {
    const sleeper = await world.member('sleeper', 'space-member')
    const client = await world.connect(sleeper)
    const sessionId = sleeper.cookie.split('=')[1] ?? ''
    await world.context.valkey.client.del(`jalon:session:${hashToken(sessionId)}`)

    // Sans annonce : seule la réévaluation périodique (toutes les dix secondes) la rattrape.
    expect(await until(() => client.closed !== null, 13_000)).toBe(true)
    expect(client.closed?.code).toBe(COLLAB_CLOSE.unauthenticated)
  }, 20_000)

  it("archiver la page ferme ses connexions en 4403, archiver l'espace passe les éditeurs en lecture", async () => {
    const page = await world.newPage('Archivage')
    const editor = await world.connect(world.owner, { pageId: page })

    const archived = await closedWithin(editor, () =>
      send(world.context, world.owner, 'post', `/api/pages/${page}/archive`, {}),
    )
    expect(archived.code).toBe(COLLAB_CLOSE.forbidden)

    const open = await world.newPage('Espace archivé')
    const live = await world.connect(world.owner, { pageId: open })
    const reader = await world.connect(world.reader, { pageId: open })
    const downgraded = await closedWithin(live, () =>
      send(world.context, world.owner, 'post', `/api/spaces/${world.spaceId}/archive`, {}),
    )

    expect(downgraded.code).toBe(COLLAB_CLOSE.readOnlyRequired)
    expect(reader.closed).toBeNull()
    const ticket = await send(
      world.context,
      world.owner,
      'post',
      `/api/pages/${open}/collab-ticket`,
    )
    expect(ticket.body.readOnly).toBe(true)
    const rejoined = await world.connect(world.owner, { pageId: open, ticket: ticket.body.ticket })
    expect(rejoined.scope).toBe('readonly')
    const put = await send(world.context, world.owner, 'put', `/api/pages/${open}/content`, {
      content: { type: 'doc', content: [{ type: 'paragraph' }] },
    })
    expect(put.status).toBe(409)
    await send(world.context, world.owner, 'post', `/api/spaces/${world.spaceId}/restore`, {})
  })

  it('convertir la page en dossier ferme les connexions de toutes les sessions en 4403', async () => {
    const page = await world.newPage('Conversion')
    const first = await world.connect(world.owner, { pageId: page })
    const second = await world.connect(world.editor, { pageId: page })

    const converted = await closedWithin(first, () =>
      send(world.context, world.owner, 'patch', `/api/pages/${page}`, { kind: 'folder' }),
    )
    await until(() => second.closed !== null, BOUND_MS)

    expect([converted.code, converted.reason]).toEqual([COLLAB_CLOSE.forbidden, 'folder'])
    expect(second.closed?.code).toBe(COLLAB_CLOSE.forbidden)
    const ticket = await send(
      world.context,
      world.editor,
      'post',
      `/api/pages/${page}/collab-ticket`,
    )
    expect(ticket.status).toBe(409)
  })

  it("une connexion révoquée en plein envoi n'applique plus aucune mise à jour", async () => {
    const page = await world.newPage('Inondation')
    const attacker = await world.member('attacker', 'space-member')
    const hostile = await world.connect(attacker, { pageId: page })
    const watcher = await world.connect(world.owner, { pageId: page })
    const binding = await world.context.prisma.roleBinding.findFirstOrThrow({
      where: { principalId: attacker.id, scopeId: world.spaceId },
    })
    let stop = false
    const flood = (async () => {
      let index = 0
      while (!stop) {
        const burst = new (await import('yjs')).Doc()
        burst.getText('junk').insert(0, `x${index}`)
        index += 1
        hostile.send(forgedUpdate(page, (await import('yjs')).encodeStateAsUpdate(burst)))
        await sleep(5)
      }
    })()
    await sleep(100)

    await send(
      world.context,
      world.owner,
      'delete',
      `/api/spaces/${world.spaceId}/members/${binding.id}`,
    )
    await until(() => hostile.closed !== null, BOUND_MS)
    const seenAfterClose = watcher.doc.getText('junk').toString()
    await sleep(300)
    stop = true
    await flood

    expect(hostile.closed?.code).toBe(COLLAB_CLOSE.forbidden)
    expect(watcher.doc.getText('junk').toString()).toBe(seenAfterClose)
  })
})
