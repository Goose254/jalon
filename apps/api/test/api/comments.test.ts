import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { mentionDoc, textDoc } from '../support/content.js'
import { person, send } from '../support/people.js'
import { createIssue, purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@comments.example.test'
const KEYS = ['CMA']

describe('commentaires : liste, création, modification, suppression', () => {
  let context: AccountsContext
  let world: TicketWorld

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await purgeTickets(context, SUFFIX, KEYS)
    await flushTestValkey(context.valkey.client)
  })

  const seed = async (): Promise<void> => {
    world = await seedTicketWorld(context, SUFFIX, 'CMA')
    await createIssue(context, world, world.member)
  }
  const path = (suffix = ''): string => `${world.base}/issues/1/comments${suffix}`
  const comment = (who: Person, body: object = textDoc('Bonjour')) =>
    send(context, who, 'post', path(), { body })
  type Person = Awaited<ReturnType<typeof person>>

  it("crée un commentaire au nom de l'appelant, sans date de modification", async () => {
    await seed()

    const created = await comment(world.otherMember)

    expect(created.status).toBe(201)
    expect(created.body).toMatchObject({
      author: { id: world.otherMember.id },
      body: textDoc('Bonjour'),
      editedAt: null,
    })
  })

  it('liste du plus ancien au plus récent, par pages à curseur', async () => {
    await seed()
    for (const text of ['un', 'deux', 'trois']) {
      await comment(world.member, textDoc(text))
    }

    const first = await send(context, world.viewer, 'get', `${path()}?limit=2`)
    const second = await send(
      context,
      world.viewer,
      'get',
      `${path()}?limit=2&cursor=${first.body.nextCursor}`,
    )

    expect(first.status).toBe(200)
    expect(first.body.comments.map((row: { body: unknown }) => row.body)).toEqual([
      textDoc('un'),
      textDoc('deux'),
    ])
    expect(second.body.comments.map((row: { body: unknown }) => row.body)).toEqual([
      textDoc('trois'),
    ])
    expect(second.body.nextCursor).toBeNull()
    expect((await send(context, world.viewer, 'get', `${path()}?cursor=zzz`)).status).toBe(400)
  })

  it('refuse un corps vide, invalide ou hostile, et une clé en trop', async () => {
    await seed()
    const bad: object[] = [
      { type: 'doc', content: [{ type: 'paragraph' }] },
      textDoc('   '),
      { type: 'doc', content: [{ type: 'script' }] },
      {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              {
                type: 'text',
                text: 'x',
                marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }],
              },
            ],
          },
        ],
      },
    ]

    for (const body of bad) {
      expect((await comment(world.member, body)).status).toBe(400)
    }
    expect((await send(context, world.member, 'post', path(), {})).status).toBe(400)
    expect(
      (await send(context, world.member, 'post', path(), { body: textDoc('a'), extra: 1 })).status,
    ).toBe(400)
  })

  it('un lecteur sans issue.comment ne commente pas, un étranger ne voit pas le ticket', async () => {
    await seed()

    expect((await comment(world.viewer)).status).toBe(403)
    expect((await comment(world.outsider)).status).toBe(404)
    expect((await send(context, world.outsider, 'get', path())).status).toBe(404)
  })

  describe('mentions', () => {
    it("refuse un compte inconnu, inactif ou qui ne lit pas le projet, et rien ne s'écrit", async () => {
      await seed()
      const inactive = await person(context, `inactive${SUFFIX}`, 'deactivated')
      const unknown = '00000000-0000-7000-8000-000000000009'

      for (const id of [unknown, inactive.id, world.outsider.id]) {
        expect((await comment(world.member, mentionDoc(id))).status).toBe(400)
      }
      expect((await send(context, world.member, 'get', path())).body.comments).toEqual([])
    })

    it('accepte un compte actif qui lit le projet, et en fait un observateur', async () => {
      await seed()

      const created = await comment(world.member, mentionDoc(world.viewer.id))
      const watchers = await send(context, world.member, 'get', `${world.base}/issues/1/watchers`)

      expect(created.status).toBe(201)
      expect(watchers.body.watchers.map((row: { id: string }) => row.id)).toContain(world.viewer.id)
    })

    it('refuse plus de 50 comptes mentionnés', async () => {
      await seed()
      const many = {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: Array.from({ length: 51 }, (_, index) => ({
              type: 'mention',
              attrs: {
                userId: `0199a000-0000-7000-8000-${String(index).padStart(12, '0')}`,
                label: 'x',
              },
            })),
          },
        ],
      }

      expect((await comment(world.member, many)).status).toBe(400)
    })
  })

  describe('modification', () => {
    it("l'auteur modifie son commentaire et la date de modification apparaît", async () => {
      await seed()
      const created = await comment(world.member)

      const edited = await send(context, world.member, 'patch', path(`/${created.body.id}`), {
        body: textDoc('Corrigé'),
      })

      expect(edited.status).toBe(200)
      expect(edited.body).toMatchObject({ body: textDoc('Corrigé') })
      expect(edited.body.editedAt).not.toBeNull()
      expect(edited.body.createdAt).toBe(created.body.createdAt)
    })

    it("un autre compte, même administrateur, ne modifie pas le commentaire de l'auteur", async () => {
      await seed()
      const created = await comment(world.member)

      for (const who of [world.otherMember, world.lead, world.admin]) {
        const edited = await send(context, who, 'patch', path(`/${created.body.id}`), {
          body: textDoc('Pris'),
        })
        expect(edited.status).toBe(403)
      }
      expect((await send(context, world.member, 'get', path())).body.comments[0].body).toEqual(
        textDoc('Bonjour'),
      )
    })

    it('un commentaire inconnu répond 404 et une modification invalide 400', async () => {
      await seed()
      const created = await comment(world.member)
      const unknown = '00000000-0000-7000-8000-000000000009'

      expect(
        (await send(context, world.member, 'patch', path(`/${unknown}`), { body: textDoc('a') }))
          .status,
      ).toBe(404)
      expect(
        (
          await send(context, world.member, 'patch', path(`/${created.body.id}`), {
            body: { type: 'doc', content: [{ type: 'paragraph' }] },
          })
        ).status,
      ).toBe(400)
    })
  })

  describe('suppression et modération', () => {
    const auditCount = (): Promise<number> =>
      context.prisma.auditEvent.count({ where: { action: 'comment.moderate' } })

    it("l'auteur supprime le sien sans trace d'audit", async () => {
      await seed()
      const before = await auditCount()
      const created = await comment(world.member)

      const removed = await send(context, world.member, 'delete', path(`/${created.body.id}`))

      expect(removed.status).toBe(204)
      expect((await send(context, world.member, 'get', path())).body.comments).toEqual([])
      expect(await auditCount()).toBe(before)
    })

    it("sans issue.comment.moderate on ne supprime pas le commentaire d'un autre, même avec issue.edit.any", async () => {
      await seed()
      const created = await comment(world.member)

      expect(
        (await send(context, world.otherMember, 'delete', path(`/${created.body.id}`))).status,
      ).toBe(403)
      expect((await send(context, world.lead, 'delete', path(`/${created.body.id}`))).status).toBe(
        403,
      )
      expect((await send(context, world.member, 'get', path())).body.comments).toHaveLength(1)
    })

    it("un modérateur supprime le commentaire d'un autre et l'audit s'écrit", async () => {
      await seed()
      const before = await auditCount()
      const created = await comment(world.member)

      const removed = await send(context, world.admin, 'delete', path(`/${created.body.id}`))

      expect(removed.status).toBe(204)
      expect(await auditCount()).toBe(before + 1)
      const event = await context.prisma.auditEvent.findFirstOrThrow({
        where: { action: 'comment.moderate', targetId: created.body.id },
      })
      expect(event).toMatchObject({ actorId: world.admin.id, targetType: 'comment' })
    })

    it("un commentaire n'écrit rien dans l'historique du ticket", async () => {
      await seed()
      const created = await comment(world.member)
      await send(context, world.member, 'patch', path(`/${created.body.id}`), {
        body: textDoc('b'),
      })
      await send(context, world.member, 'delete', path(`/${created.body.id}`))

      const history = await send(context, world.member, 'get', `${world.base}/issues/1/history`)

      expect(history.body.changes.map((row: { field: string }) => row.field)).toEqual(['created'])
    })

    it('un commentaire inconnu répond 404', async () => {
      await seed()

      const removed = await send(
        context,
        world.admin,
        'delete',
        path('/00000000-0000-7000-8000-000000000009'),
      )

      expect(removed.status).toBe(404)
    })
  })

  it('le compteur du ticket suit les commentaires', async () => {
    await seed()
    await comment(world.member)
    const second = await comment(world.otherMember)
    await send(context, world.otherMember, 'delete', path(`/${second.body.id}`))

    const issue = await send(context, world.viewer, 'get', `${world.base}/issues/1`)

    expect(issue.body.commentCount).toBe(1)
  })
})
