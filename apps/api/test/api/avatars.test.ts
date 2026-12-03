import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import {
  AttachmentMissingError,
  AttachmentStorage,
} from '../../src/attachments/attachment-storage.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { call } from '../support/admin.js'
import { jpeg, png, pngChunk, webpExtended } from '../support/avatar-images.js'
import { textDoc } from '../support/content.js'
import { person, purgePeople, send, withInstanceRole } from '../support/people.js'
import type { Person } from '../support/people.js'
import { createIssue, seedTicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@avatars.example.test'
const KEYS = ['AVA']

describe('avatars : image intégrée, image déposée, route de lecture, retrait par un administrateur', () => {
  let context: AccountsContext

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await purgePeople(context, SUFFIX, KEYS)
    await flushTestValkey(context.valkey.client)
  })

  const upload = (who: Person, bytes: Buffer, declared = 'application/octet-stream') =>
    call(context, 'put', '/api/account/avatar/image', who.cookie)
      .set('Content-Type', declared)
      .send(bytes)

  const me = async (who: Person) => (await call(context, 'get', '/api/auth/me', who.cookie)).body
  const keyOf = async (who: Person): Promise<string | undefined> =>
    (await context.prisma.userAvatarImage.findUnique({ where: { userId: who.id } }))?.storageKey
  const stored = async (key: string): Promise<boolean> => {
    try {
      ;(await context.app.get(AttachmentStorage).open(key)).destroy()

      return true
    } catch (error) {
      if (error instanceof AttachmentMissingError) {
        return false
      }
      throw error
    }
  }

  describe("dépôt d'une image", () => {
    it("range l'image, la sert avec le type reconnu dans le contenu et passe l'avatar à tous les comptes", async () => {
      const alice = await person(context, `alice${SUFFIX}`)
      const bob = await person(context, `bob${SUFFIX}`)
      const image = png(256, 256)

      // Le type annoncé et le nom du fichier ne comptent pas : le contenu décide.
      const created = await upload(alice, image, 'image/jpeg')
      const profile = await call(context, 'get', '/api/account/profile', alice.cookie)
      const served = await call(context, 'get', `/api/avatars/${alice.id}?v=1`, bob.cookie)

      expect(created.status).toBe(204)
      expect((await me(alice)).avatar).toEqual({ kind: 'image', version: 1 })
      expect(profile.body.avatar).toEqual({ kind: 'image', version: 1 })
      expect(served.status).toBe(200)
      expect(served.headers['content-type']).toBe('image/png')
      expect(served.headers['x-content-type-options']).toBe('nosniff')
      expect(served.headers['content-security-policy']).toBe("default-src 'none'; sandbox")
      expect(served.headers['cache-control']).toBe('private, max-age=31536000, immutable')
      expect(served.headers['cross-origin-resource-policy']).toBe('same-origin')
      expect(Buffer.from(served.body).equals(image)).toBe(true)
      expect(
        await context.prisma.auditEvent.count({
          where: { action: 'account.avatar.image', actorId: alice.id },
        }),
      ).toBe(1)
    })

    it("remplace l'image : une seule par compte, la précédente est effacée, la version change", async () => {
      const alice = await person(context, `alice${SUFFIX}`)
      await upload(alice, png(256, 256))
      const first = (await keyOf(alice)) as string

      const replaced = await upload(alice, jpeg(200, 200))
      const second = (await keyOf(alice)) as string
      const served = await call(context, 'get', `/api/avatars/${alice.id}`, alice.cookie)

      expect(replaced.status).toBe(204)
      expect(second).not.toBe(first)
      expect(await stored(first)).toBe(false)
      expect(await stored(second)).toBe(true)
      expect(await context.prisma.userAvatarImage.count({ where: { userId: alice.id } })).toBe(1)
      expect(served.headers['content-type']).toBe('image/jpeg')
      expect((await me(alice)).avatar).toEqual({ kind: 'image', version: 2 })
    })

    it("accepte une image avec métadonnées et octets en trop, et ne range que l'image nettoyée", async () => {
      const alice = await person(context, `alice${SUFFIX}`)
      const dirty = png(64, 64, {
        extra: [pngChunk('eXIf', Buffer.alloc(8)), pngChunk('tEXt', Buffer.from('Lieu\0ici'))],
        trailing: Buffer.from('PK\x03\x04'),
      })

      const created = await upload(alice, dirty)
      const served = await call(context, 'get', `/api/avatars/${alice.id}?v=1`, alice.cookie)

      expect(created.status).toBe(204)
      expect(served.status).toBe(200)
      expect(Buffer.from(served.body).equals(png(64, 64))).toBe(true)
    })

    it('refuse sans rien ranger : trop gros, vide, hors format, animé, non carré, trop grand', async () => {
      const alice = await person(context, `alice${SUFFIX}`)
      const cases: [string, Buffer, number, string?][] = [
        ['trop gros', Buffer.alloc(1024 * 1024 + 1, 1), 413],
        ['vide', Buffer.alloc(0), 400, 'malformed'],
        [
          'svg',
          Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>'),
          400,
          'unsupported_type',
        ],
        ['animé', webpExtended(64, 64, 0x02), 400, 'animated'],
        ['non carré', png(256, 128), 400, 'not_square'],
        ['trop grand', png(8, 8, { declared: [2000, 2000] }), 400, 'dimensions'],
      ]

      for (const [label, bytes, status, reason] of cases) {
        const response = await upload(alice, bytes)
        expect(response.status, label).toBe(status)
        if (reason !== undefined) {
          expect(response.body.reason, label).toBe(reason)
        }
      }

      expect(await keyOf(alice)).toBeUndefined()
      expect((await me(alice)).avatar).toEqual({ kind: 'initials' })
    })

    it('exige une session', async () => {
      const response = await call(context, 'put', '/api/account/avatar/image').send(png(64, 64))
      const removal = await call(context, 'delete', '/api/account/avatar')

      expect([response.status, removal.status]).toEqual([401, 401])
    })
  })

  describe('image intégrée et retour aux initiales', () => {
    it("choisit une image de la liste fermée, refuse un autre nom, et efface l'image déposée qu'elle remplace", async () => {
      const alice = await person(context, `alice${SUFFIX}`)
      await upload(alice, png(64, 64))
      const key = (await keyOf(alice)) as string

      const unknown = await call(context, 'put', '/api/account/avatar', alice.cookie).send({
        preset: 'visage-reel',
      })
      const chosen = await call(context, 'put', '/api/account/avatar', alice.cookie).send({
        preset: 'orbit',
      })

      expect(unknown.status).toBe(400)
      expect(chosen.status).toBe(204)
      expect((await me(alice)).avatar).toEqual({ kind: 'preset', preset: 'orbit' })
      expect(await stored(key)).toBe(false)
      expect((await call(context, 'get', `/api/avatars/${alice.id}`, alice.cookie)).status).toBe(
        404,
      )
    })

    it("retirer l'image revient aux initiales, efface le fichier et garde la couleur choisie", async () => {
      const alice = await person(context, `alice${SUFFIX}`)
      await call(context, 'patch', '/api/account/profile', alice.cookie).send({ avatarColor: 'ok' })
      await upload(alice, png(64, 64))
      const key = (await keyOf(alice)) as string

      const removed = await call(context, 'delete', '/api/account/avatar', alice.cookie)

      expect(removed.status).toBe(204)
      expect((await me(alice)).avatar).toEqual({ kind: 'initials', color: 'ok' })
      expect(await stored(key)).toBe(false)
      expect(await context.prisma.userAvatarImage.count({ where: { userId: alice.id } })).toBe(0)
    })
  })

  describe('route de lecture', () => {
    it("refuse sans session, ne trahit pas l'absence d'image, et ne sert pas un fichier disparu", async () => {
      const alice = await person(context, `alice${SUFFIX}`)
      const bob = await person(context, `bob${SUFFIX}`)
      await upload(alice, png(64, 64))
      const key = (await keyOf(alice)) as string

      const anonymous = await call(context, 'get', `/api/avatars/${alice.id}`)
      const none = await call(context, 'get', `/api/avatars/${bob.id}`, bob.cookie)
      const malformed = await call(context, 'get', '/api/avatars/pas-un-identifiant', bob.cookie)
      await context.app.get(AttachmentStorage).remove(key)
      const missing = await call(context, 'get', `/api/avatars/${alice.id}`, bob.cookie)

      expect([anonymous.status, none.status, malformed.status, missing.status]).toEqual([
        401, 404, 404, 404,
      ])
    })

    it("ne sert plus l'image d'un compte désactivé", async () => {
      const alice = await person(context, `alice${SUFFIX}`)
      const bob = await person(context, `bob${SUFFIX}`)
      await upload(alice, png(64, 64))
      await context.prisma.user.update({ where: { id: alice.id }, data: { status: 'deactivated' } })

      expect((await call(context, 'get', `/api/avatars/${alice.id}`, bob.cookie)).status).toBe(404)
    })
  })

  describe('retrait par un administrateur', () => {
    it("retire l'image d'une personne, au journal, sans pouvoir en poser une", async () => {
      const admin = await withInstanceRole(context, `admin${SUFFIX}`, 'instance-admin')
      const alice = await person(context, `alice${SUFFIX}`)
      await upload(alice, png(64, 64))
      const key = (await keyOf(alice)) as string

      const denied = await call(
        context,
        'delete',
        `/api/admin/users/${alice.id}/avatar`,
        (await person(context, `bob${SUFFIX}`)).cookie,
      )
      const removed = await call(
        context,
        'delete',
        `/api/admin/users/${alice.id}/avatar`,
        admin.cookie,
      )
      const setting = await call(
        context,
        'put',
        `/api/admin/users/${alice.id}/avatar`,
        admin.cookie,
      ).send(png(64, 64))
      const missing = await call(
        context,
        'delete',
        `/api/admin/users/${'0'.repeat(8)}-0000-7000-8000-000000000000/avatar`,
        admin.cookie,
      )

      expect(denied.status).toBe(403)
      expect(removed.status).toBe(204)
      expect(setting.status).toBe(404)
      expect(missing.status).toBe(404)
      expect(await stored(key)).toBe(false)
      expect((await call(context, 'get', '/api/auth/me', alice.cookie)).body.avatar).toEqual({
        kind: 'initials',
      })
      const events = await context.prisma.auditEvent.findMany({
        where: { action: 'user.avatar.removed', targetId: alice.id },
      })
      expect(events.map((event) => event.actorId)).toEqual([admin.id])
    })
  })

  describe('la référence de compte dans les vues', () => {
    it("porte l'avatar des tickets, commentaires, observateurs, membres, personnes du projet, annuaire et activité", async () => {
      const world = await seedTicketWorld(context, SUFFIX, 'AVA')
      await upload(world.member, png(64, 64))
      await call(context, 'put', '/api/account/avatar', world.otherMember.cookie).send({
        preset: 'peak',
      })
      await call(context, 'patch', '/api/account/profile', world.lead.cookie).send({
        avatarColor: 'warn',
      })
      const image = { kind: 'image', version: 1 }
      const preset = { kind: 'preset', preset: 'peak' }

      const created = await createIssue(context, world, world.lead, {
        assigneeId: world.otherMember.id,
      })
      const commented = await send(
        context,
        world.member,
        'post',
        `${world.base}/issues/1/comments`,
        { body: textDoc('Salut') },
      )
      const watchers = await send(context, world.member, 'get', `${world.base}/issues/1/watchers`)
      const members = await send(context, world.viewer, 'get', `${world.base}/members`)
      const people = await send(context, world.viewer, 'get', `${world.base}/people`)
      const directory = await send(
        context,
        world.admin,
        'get',
        `/api/directory/users?q=member${SUFFIX.slice(0, 7)}`,
      )
      const history = await send(context, world.viewer, 'get', `${world.base}/issues/1/history`)
      const feed = await send(context, world.viewer, 'get', `${world.base}/activity`)

      expect(created.body.reporter.avatar).toEqual({ kind: 'initials', color: 'warn' })
      expect(created.body.assignee.avatar).toEqual(preset)
      expect(commented.body.author.avatar).toEqual(image)
      expect(watchers.body.watchers.map((item: { avatar: unknown }) => item.avatar)).toContainEqual(
        image,
      )
      const byId = (rows: { id?: string; principalId?: string; avatar: unknown }[], id: string) =>
        rows.find((row) => (row.principalId ?? row.id) === id)?.avatar
      expect(byId(members.body.members, world.member.id)).toEqual(image)
      expect(byId(members.body.members, world.lead.id)).toEqual({ kind: 'initials', color: 'warn' })
      expect(byId(people.body.people, world.otherMember.id)).toEqual(preset)
      expect(directory.status).toBe(200)
      expect(byId(directory.body.users, world.member.id)).toEqual(image)
      expect(
        history.body.changes.every(
          (change: { actor: { avatar?: unknown } | null }) =>
            change.actor === null || change.actor.avatar !== undefined,
        ),
      ).toBe(true)
      expect(feed.body.events[0].actor.avatar).toEqual(image)
    })

    it("garde l'application d'un compte de service et ne montre aucune image intégrée inconnue", async () => {
      const alice = await person(context, `alice${SUFFIX}`)
      await context.prisma.user.update({
        where: { id: alice.id },
        data: { avatarKind: 'preset', avatarPreset: 'supprimee' },
      })

      expect((await me(alice)).avatar).toEqual({ kind: 'initials' })
    })
  })
})
