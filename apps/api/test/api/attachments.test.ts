import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { AttachmentRepo } from '../../src/attachments/attachment.repo.js'
import { AuthzService } from '../../src/authz/authz.service.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { call } from '../support/admin.js'
import { clearStoredFiles, pngBytes, storedFiles, upload } from '../support/content.js'
import { send } from '../support/people.js'
import { createIssue, purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@attach.example.test'
const KEYS = ['ATA']
const CAP = 2_000

describe('pièces jointes : envoi, contenu, suppression', () => {
  let context: AccountsContext
  let world: TicketWorld
  const previousCap = process.env['ATTACHMENT_MAX_BYTES']

  beforeAll(async () => {
    process.env['ATTACHMENT_MAX_BYTES'] = String(CAP)
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
    await clearStoredFiles()
    if (previousCap === undefined) {
      delete process.env['ATTACHMENT_MAX_BYTES']
    } else {
      process.env['ATTACHMENT_MAX_BYTES'] = previousCap
    }
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await purgeTickets(context, SUFFIX, KEYS)
    await flushTestValkey(context.valkey.client)
    await clearStoredFiles()
  })

  const seed = async (): Promise<void> => {
    world = await seedTicketWorld(context, SUFFIX, 'ATA')
    await createIssue(context, world, world.member)
  }
  const path = (suffix = ''): string => `${world.base}/issues/1/attachments${suffix}`
  const png = { content: pngBytes(), filename: 'photo.png' }

  describe('envoi', () => {
    it('enregistre le fichier sous une clé générée, avec sa taille, son empreinte et le type reconnu', async () => {
      await seed()
      const content = pngBytes('pixels')

      const created = await upload(context, world.member, path(), {
        content,
        filename: '../../etc/passwd.png',
        contentType: 'text/html',
      })

      expect(created.status).toBe(201)
      expect(created.body).toMatchObject({
        fileName: 'passwd.png',
        contentType: 'image/png',
        size: content.length,
        sha256: createHash('sha256').update(content).digest('hex'),
        uploader: { id: world.member.id },
      })
      const files = await storedFiles()
      expect(files).toHaveLength(1)
      expect(files[0]).not.toContain('passwd')
      expect(await readFile(files[0] as string)).toEqual(content)
      const row = await context.prisma.issueAttachment.findFirstOrThrow()
      expect(files[0]).toContain(row.storageKey)
    })

    it("ne croit pas le type déclaré : un faux PNG déclaré image/png reste un flux d'octets", async () => {
      await seed()

      const created = await upload(context, world.member, path(), {
        content: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'),
        filename: 'dessin.png',
        contentType: 'image/png',
      })

      expect(created.body.contentType).toBe('application/octet-stream')
    })

    it('refuse un lecteur sans issue.attach (403) et un étranger au projet (404), sans rien ranger', async () => {
      await seed()

      expect((await upload(context, world.viewer, path(), png)).status).toBe(403)
      expect((await upload(context, world.outsider, path(), png)).status).toBe(404)
      expect(await storedFiles()).toEqual([])
    })

    it("refuse un autre champ, un second fichier, une requête sans fichier ou qui n'est pas multipart, sans rien ranger", async () => {
      await seed()

      const withField = await upload(context, world.member, path(), png, {
        fields: { note: 'x' },
      })
      const twoFiles = await upload(context, world.member, path(), png, {
        second: { content: Buffer.from('autre'), filename: 'b.txt' },
      })
      const noFile = await call(context, 'post', path(), world.member.cookie).field('a', 'b')
      const json = await send(context, world.member, 'post', path(), { file: 'x' })

      expect([withField.status, twoFiles.status, noFile.status, json.status]).toEqual([
        400, 400, 400, 400,
      ])
      expect(await storedFiles()).toEqual([])
      expect(await context.prisma.issueAttachment.count()).toBe(0)
    })

    it('arrête un fichier trop gros pendant la réception, sans rien ranger ni inscrire', async () => {
      await seed()

      // Sous la marge de l'enveloppe : c'est le compteur du flux qui coupe.
      const streamed = await upload(context, world.member, path(), {
        content: Buffer.alloc(CAP + 1, 1),
        filename: 'gros.bin',
      })
      // Au-delà : la taille annoncée suffit à refuser avant de lire.
      const announced = await upload(context, world.member, path(), {
        content: Buffer.alloc(200_000, 1),
        filename: 'enorme.bin',
      })
      const exact = await upload(context, world.member, path(), {
        content: Buffer.alloc(CAP, 1),
        filename: 'juste.bin',
      })

      expect([streamed.status, announced.status, exact.status]).toEqual([413, 413, 201])
      expect(await storedFiles()).toHaveLength(1)
      expect(await context.prisma.issueAttachment.count()).toBe(1)
    })

    it("refuse la 51e pièce jointe d'un ticket et ne garde pas le fichier", async () => {
      await seed()
      const issue = await context.prisma.issue.findFirstOrThrow({ where: { number: 1 } })
      await context.prisma.issueAttachment.createMany({
        data: Array.from({ length: 50 }, (_, index) => ({
          issueId: issue.id,
          fileName: `f${index}`,
          contentType: 'application/octet-stream',
          size: 1,
          sha256: 'a'.repeat(64),
          storageKey: `k${index}`,
        })),
      })

      const refused = await upload(context, world.member, path(), png)

      expect(refused.status).toBe(409)
      expect(refused.body).toMatchObject({ reason: 'attachment_limit' })
      expect(await storedFiles()).toEqual([])
    })

    it("efface le fichier rangé quand l'inscription échoue", async () => {
      await seed()
      vi.spyOn(context.app.get(AttachmentRepo), 'create').mockRejectedValueOnce(new Error('panne'))

      const failed = await upload(context, world.member, path(), png)

      expect(failed.status).toBe(500)
      expect(await storedFiles()).toEqual([])
    })

    it("écrit l'ajout et le retrait dans l'historique, et compte les pièces jointes", async () => {
      await seed()
      const created = await upload(context, world.member, path(), png)
      expect(
        (await send(context, world.viewer, 'get', `${world.base}/issues/1`)).body,
      ).toMatchObject({ attachmentCount: 1 })

      await send(context, world.member, 'delete', path(`/${created.body.id}`))

      const history = (await send(context, world.member, 'get', `${world.base}/issues/1/history`))
        .body.changes
      expect(history.slice(1).map((row: { field: string }) => row.field)).toEqual([
        'attachment',
        'attachment',
      ])
      expect(history[1]).toMatchObject({ before: null, after: { id: created.body.id } })
      expect(history[2]).toMatchObject({ before: { id: created.body.id }, after: null })
    })
  })

  describe('liste et contenu', () => {
    it('liste pour tout lecteur du projet, jamais pour un étranger', async () => {
      await seed()
      await upload(context, world.member, path(), png)

      const list = await send(context, world.viewer, 'get', path())

      expect(list.status).toBe(200)
      expect(list.body.attachments).toHaveLength(1)
      expect(JSON.stringify(list.body)).not.toContain('storageKey')
      expect((await send(context, world.outsider, 'get', path())).status).toBe(404)
    })

    it('sert une image raster en ligne avec les en-têtes de protection', async () => {
      await seed()
      const content = pngBytes('image')
      const created = await upload(context, world.member, path(), {
        content,
        filename: 'é (1) *.png',
      })

      const response = await send(context, world.viewer, 'get', path(`/${created.body.id}/content`))

      expect(response.status).toBe(200)
      expect(response.headers).toMatchObject({
        'content-type': 'image/png',
        'x-content-type-options': 'nosniff',
        'content-security-policy': 'sandbox',
        'cache-control': 'private, no-store',
      })
      expect(response.headers['content-disposition']).toBe(
        `inline; filename="_ (1) *.png"; filename*=UTF-8''%C3%A9%20%281%29%20%2A.png`,
      )
      expect(response.body).toEqual(content)
    })

    it.each([
      ['page.html', '<html><script>alert(1)</script></html>'],
      ['dessin.svg', '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>'],
      ['notes.txt', 'du texte'],
    ])('sert %s en téléchargement, jamais en ligne', async (filename, text) => {
      await seed()
      const created = await upload(context, world.member, path(), {
        content: Buffer.from(text),
        filename,
        contentType: 'text/html',
      })

      const response = await send(context, world.viewer, 'get', path(`/${created.body.id}/content`))

      expect(response.status).toBe(200)
      expect(response.headers['content-type']).toBe('application/octet-stream')
      expect(response.headers['content-disposition']).toMatch(/^attachment; /)
      expect(response.headers['x-content-type-options']).toBe('nosniff')
      expect(response.headers['content-security-policy']).toBe('sandbox')
    })

    it('répond 404 pour un étranger, pour un identifiant inconnu et pour un fichier disparu', async () => {
      await seed()
      const created = await upload(context, world.member, path(), png)
      const unknown = '00000000-0000-7000-8000-000000000009'

      const stranger = await send(
        context,
        world.outsider,
        'get',
        path(`/${created.body.id}/content`),
      )
      const missing = await send(context, world.viewer, 'get', path(`/${unknown}/content`))
      await clearStoredFiles()
      const gone = await send(context, world.viewer, 'get', path(`/${created.body.id}/content`))

      expect([stranger.status, missing.status, gone.status]).toEqual([404, 404, 404])
    })

    it('revérifie les droits à chaque requête : un accès retiré ferme le contenu', async () => {
      await seed()
      const created = await upload(context, world.member, path(), png)
      const url = path(`/${created.body.id}/content`)
      expect((await send(context, world.viewer, 'get', url)).status).toBe(200)

      await context.prisma.roleBinding.deleteMany({ where: { principalId: world.viewer.id } })
      await context.app.get(AuthzService).bumpVersion()

      expect((await send(context, world.viewer, 'get', url)).status).toBe(404)
    })

    it("ne sert pas la pièce jointe d'un autre ticket sous ce ticket", async () => {
      await seed()
      await createIssue(context, world, world.member)
      const created = await upload(context, world.member, path(), png)

      const other = await send(
        context,
        world.member,
        'get',
        `${world.base}/issues/2/attachments/${created.body.id}/content`,
      )

      expect(other.status).toBe(404)
    })
  })

  describe('suppression', () => {
    const moderations = (): Promise<number> =>
      context.prisma.auditEvent.count({ where: { action: 'attachment.moderate' } })

    it('le déposant supprime la sienne : ligne et fichier partent, sans audit', async () => {
      await seed()
      const before = await moderations()
      const created = await upload(context, world.member, path(), png)

      const removed = await send(context, world.member, 'delete', path(`/${created.body.id}`))

      expect(removed.status).toBe(204)
      expect(await storedFiles()).toEqual([])
      expect(await context.prisma.issueAttachment.count()).toBe(0)
      expect(await moderations()).toBe(before)
    })

    it("un autre porteur d'issue.attach ou un lecteur ne supprime pas celle d'un autre", async () => {
      await seed()
      const created = await upload(context, world.member, path(), png)

      expect(
        (await send(context, world.otherMember, 'delete', path(`/${created.body.id}`))).status,
      ).toBe(403)
      expect(
        (await send(context, world.viewer, 'delete', path(`/${created.body.id}`))).status,
      ).toBe(403)
      expect(await storedFiles()).toHaveLength(1)
    })

    it("un porteur d'issue.edit.any supprime celle d'un autre, et le geste est audité", async () => {
      await seed()
      const before = await moderations()
      const created = await upload(context, world.member, path(), png)

      const removed = await send(context, world.lead, 'delete', path(`/${created.body.id}`))

      expect(removed.status).toBe(204)
      expect(await storedFiles()).toEqual([])
      expect(await moderations()).toBe(before + 1)
      const event = await context.prisma.auditEvent.findFirstOrThrow({
        where: { action: 'attachment.moderate', targetId: created.body.id },
      })
      expect(event).toMatchObject({ actorId: world.lead.id, targetType: 'attachment' })
    })

    it('un échec de suppression du fichier ne fait pas échouer la requête', async () => {
      await seed()
      const created = await upload(context, world.member, path(), png)
      const key = (await context.prisma.issueAttachment.findFirstOrThrow()).storageKey
      await clearStoredFiles()

      const removed = await send(context, world.member, 'delete', path(`/${created.body.id}`))

      expect(removed.status).toBe(204)
      expect(key).toBeTruthy()
    })

    it('supprimer le ticket supprime ses fichiers', async () => {
      await seed()
      await upload(context, world.member, path(), png)
      await upload(context, world.member, path(), { content: pngBytes('2'), filename: 'b.png' })
      expect(await storedFiles()).toHaveLength(2)

      const removed = await send(context, world.admin, 'delete', `${world.base}/issues/1`)

      expect(removed.status).toBe(204)
      expect(await storedFiles()).toEqual([])
      expect(await context.prisma.issueAttachment.count()).toBe(0)
    })
  })
})
