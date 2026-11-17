import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { textDoc } from '../support/content.js'
import { person, send } from '../support/people.js'
import { createIssue, purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@watchers.example.test'
const KEYS = ['WTA']

describe('observateurs', () => {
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

  const seed = async (
    body: (made: TicketWorld) => Record<string, unknown> = () => ({}),
  ): Promise<void> => {
    world = await seedTicketWorld(context, SUFFIX, 'WTA')
    await createIssue(context, world, world.member, body(world))
  }
  const path = (suffix = ''): string => `${world.base}/issues/1/watchers${suffix}`
  const ids = async (): Promise<string[]> =>
    ((await send(context, world.viewer, 'get', path())).body.watchers as { id: string }[]).map(
      (watcher) => watcher.id,
    )

  describe('observateurs automatiques', () => {
    it('le déclarant observe son ticket dès la création', async () => {
      await seed()

      expect(await ids()).toEqual([world.member.id])
    })

    it("le responsable d'une création est observateur avec le déclarant", async () => {
      await seed((made) => ({ assigneeId: made.member.id }))

      expect(await ids()).toEqual([world.member.id])
      await send(context, world.admin, 'post', `${world.base}/issues`, {
        typeId: world.types['Tâche'],
        title: 'Deux',
        assigneeId: world.lead.id,
      })
      const two = await send(context, world.viewer, 'get', `${world.base}/issues/2/watchers`)
      expect(two.body.watchers.map((row: { id: string }) => row.id).sort()).toEqual(
        [world.admin.id, world.lead.id].sort(),
      )
    })

    it("un responsable désigné plus tard devient observateur, sans retirer l'ancien", async () => {
      await seed()

      await send(context, world.lead, 'patch', `${world.base}/issues/1`, {
        version: 1,
        assigneeId: world.otherMember.id,
      })

      expect((await ids()).sort()).toEqual([world.member.id, world.otherMember.id].sort())
    })

    it('qui commente ou est mentionné devient observateur', async () => {
      await seed()

      await send(context, world.otherMember, 'post', `${world.base}/issues/1/comments`, {
        body: textDoc('un mot'),
      })
      await send(context, world.member, 'post', `${world.base}/issues/1/comments`, {
        body: {
          type: 'doc',
          content: [
            {
              type: 'paragraph',
              content: [{ type: 'mention', attrs: { userId: world.viewer.id, label: 'V' } }],
            },
          ],
        },
      })

      expect((await ids()).sort()).toEqual(
        [world.member.id, world.otherMember.id, world.viewer.id].sort(),
      )
    })

    it('un compte qui cesse de suivre ne revient pas sans un nouveau geste', async () => {
      await seed()
      await send(context, world.member, 'delete', path(`/${world.member.id}`))

      await send(context, world.member, 'patch', `${world.base}/issues/1`, {
        version: 1,
        title: 'Autre titre',
      })

      expect(await ids()).toEqual([])
    })
  })

  describe('suivre et cesser de suivre', () => {
    it('tout lecteur du projet suit et cesse de suivre pour lui-même, sans effet en double', async () => {
      await seed()

      const first = await send(context, world.viewer, 'post', path(), {})
      const again = await send(context, world.viewer, 'post', path(), {})

      expect([first.status, again.status]).toEqual([200, 200])
      expect(first.body).toMatchObject({ id: world.viewer.id })
      expect(await ids()).toContain(world.viewer.id)
      expect(
        (await send(context, world.viewer, 'delete', path(`/${world.viewer.id}`))).status,
      ).toBe(204)
      expect(
        (await send(context, world.viewer, 'delete', path(`/${world.viewer.id}`))).status,
      ).toBe(204)
      expect(await ids()).not.toContain(world.viewer.id)
    })

    it('un étranger au projet ne voit ni ne suit', async () => {
      await seed()

      expect((await send(context, world.outsider, 'get', path())).status).toBe(404)
      expect((await send(context, world.outsider, 'post', path(), {})).status).toBe(404)
    })

    it('ajouter ou retirer un autre compte demande issue.edit.any, et le compte doit lire le projet', async () => {
      await seed()
      const inactive = await person(context, `inactive${SUFFIX}`, 'deactivated')

      const byMember = await send(context, world.member, 'post', path(), {
        userId: world.viewer.id,
      })
      const byLead = await send(context, world.lead, 'post', path(), { userId: world.viewer.id })
      const outsider = await send(context, world.lead, 'post', path(), {
        userId: world.outsider.id,
      })
      const deactivated = await send(context, world.lead, 'post', path(), { userId: inactive.id })
      const removeByMember = await send(
        context,
        world.otherMember,
        'delete',
        path(`/${world.viewer.id}`),
      )
      const removeByLead = await send(context, world.lead, 'delete', path(`/${world.viewer.id}`))

      expect([
        byMember.status,
        byLead.status,
        outsider.status,
        deactivated.status,
        removeByMember.status,
        removeByLead.status,
      ]).toEqual([403, 200, 400, 400, 403, 204])
      expect(await ids()).not.toContain(world.viewer.id)
    })

    it('refuse un corps avec une clé en trop ou un identifiant mal formé', async () => {
      await seed()

      expect((await send(context, world.viewer, 'post', path(), { extra: 1 })).status).toBe(400)
      expect((await send(context, world.viewer, 'post', path(), { userId: 'x' })).status).toBe(400)
      expect((await send(context, world.viewer, 'delete', path('/pas-un-id'))).status).toBe(404)
    })
  })

  describe("compteurs et marque de l'appelant sur le ticket", () => {
    it('watcherCount et watching suivent le ticket, par appelant', async () => {
      await seed()
      await send(context, world.viewer, 'post', path(), {})

      const asViewer = await send(context, world.viewer, 'get', `${world.base}/issues/1`)
      const asMember = await send(context, world.member, 'get', `${world.base}/issues/1`)
      const asLead = await send(context, world.lead, 'get', `${world.base}/issues/1`)

      expect(asViewer.body).toMatchObject({ watcherCount: 2, watching: true })
      expect(asMember.body).toMatchObject({ watcherCount: 2, watching: true })
      expect(asLead.body).toMatchObject({ watcherCount: 2, watching: false })
    })

    it('la liste, la création, la modification, la transition et la clé portent la marque', async () => {
      await seed()
      const list = await send(context, world.otherMember, 'get', `${world.base}/issues`)
      const created = await createIssue(context, world, world.otherMember)
      const patched = await send(context, world.member, 'patch', `${world.base}/issues/1`, {
        version: 1,
        title: 'Autre',
      })
      const byKey = await send(context, world.member, 'get', '/api/issues/WTA-1')

      expect(list.body.issues[0]).toMatchObject({ watching: false, watcherCount: 1 })
      expect(created.body).toMatchObject({ watching: true, watcherCount: 1 })
      expect(patched.body).toMatchObject({ watching: true })
      expect(byKey.body).toMatchObject({ watching: true })
      const moved = await send(
        context,
        world.member,
        'post',
        `${world.base}/issues/1/transitions`,
        {
          transitionId: (
            await send(context, world.member, 'get', `${world.base}/issues/1/transitions`)
          ).body.transitions[0].id,
          version: patched.body.version,
        },
      )
      expect(moved.body).toMatchObject({ watching: true })
    })
  })
})
