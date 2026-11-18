import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'

import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { PageArchiveService } from '../../src/pages/page-archive.service.js'
import { until } from '../support/collab-client.js'
import { startCollabWorld } from '../support/collab-world.js'
import type { CollabWorld } from '../support/collab-world.js'
import { clearStoredFiles, pngBytes, storedFiles, upload } from '../support/content.js'
import { send } from '../support/people.js'
import type { Person } from '../support/people.js'

const SUFFIX = '@page-attachments.example.test'
const OVERRIDES = { COLLAB_STORE_DELAY_MS: '50', ATTACHMENT_MAX_BYTES: '2000' } as const

const withImage = (attachmentId: string): object => ({
  type: 'doc',
  content: [
    { type: 'paragraph', content: [{ type: 'text', text: 'avec image' }] },
    { type: 'image', attrs: { attachmentId, alt: 'schéma', width: null } },
  ],
})

describe('pièces jointes et images des pages', () => {
  let world: CollabWorld
  const saved: Record<string, string | undefined> = {}

  beforeAll(async () => {
    for (const [name, value] of Object.entries(OVERRIDES)) {
      saved[name] = process.env[name]
      process.env[name] = value
    }
    world = await startCollabWorld('PAT', SUFFIX)
  })

  afterAll(async () => {
    await world.cleanup()
    await clearStoredFiles()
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

  const path = (page: string, suffix = ''): string => `/api/pages/${page}/attachments${suffix}`
  const png = { content: pngBytes(), filename: 'photo.png' }
  const put = (who: Person, page: string, content: object) =>
    send(world.context, who, 'put', `/api/pages/${page}/content`, { content })
  const up = (who: Person, page: string, file = png) => upload(world.context, who, path(page), file)

  it('range le fichier sous une clé générée, avec sa taille, son empreinte et le type reconnu', async () => {
    const page = await world.newPage('Envoi')
    const content = pngBytes('pixels')

    const created = await up(world.editor, page, { content, filename: '../../etc/passwd.png' })

    expect(created.status).toBe(201)
    expect(created.body).toMatchObject({
      fileName: 'passwd.png',
      contentType: 'image/png',
      size: content.length,
      sha256: createHash('sha256').update(content).digest('hex'),
      uploader: { id: world.editor.id },
    })
    const row = await world.context.prisma.pageAttachment.findFirstOrThrow({
      where: { pageId: page },
    })
    const file = (await storedFiles()).find((name) => name.includes(row.storageKey))
    expect(await readFile(file as string)).toEqual(content)
    const listed = await send(world.context, world.reader, 'get', path(page))
    expect(listed.body.attachments.map((entry: { id: string }) => entry.id)).toEqual([
      created.body.id,
    ])
  })

  it('refuse un lecteur (403), un inconnu (404), un envoi qui dépasse la taille permise (413) et un faux type', async () => {
    const page = await world.newPage('Refus')
    const before = (await storedFiles()).length

    const reader = await up(world.reader, page)
    const outsider = await up(world.outsider, page)
    const large = await up(world.editor, page, {
      content: Buffer.alloc(2001, 1),
      filename: 'gros.bin',
    })
    const fake = await up(world.editor, page, {
      content: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'),
      filename: 'dessin.png',
    })

    expect([reader.status, outsider.status, large.status]).toEqual([403, 404, 413])
    expect(fake.body.contentType).toBe('application/octet-stream')
    expect((await storedFiles()).length).toBe(before + 1)
  })

  it('sert le contenu avec les mêmes en-têtes que pour un ticket, et vérifie la lecture à chaque requête', async () => {
    const page = await world.newPage('Téléchargement')
    const image = (await up(world.editor, page)).body.id as string
    const other = (
      await up(world.editor, page, { content: Buffer.from('%PDF-1.4 test'), filename: 'note.pdf' })
    ).body.id as string

    const inline = await send(world.context, world.reader, 'get', path(page, `/${image}/content`))
    const download = await send(world.context, world.reader, 'get', path(page, `/${other}/content`))
    const hidden = await send(world.context, world.outsider, 'get', path(page, `/${image}/content`))

    expect(inline.status).toBe(200)
    expect(inline.headers['content-type']).toBe('image/png')
    expect(inline.headers['content-disposition']).toContain('inline')
    expect(inline.headers['x-content-type-options']).toBe('nosniff')
    expect(inline.headers['content-security-policy']).toBe('sandbox')
    expect(inline.headers['cache-control']).toBe('private, no-store')
    expect(download.headers['content-type']).toBe('application/octet-stream')
    expect(download.headers['content-disposition']).toContain('attachment')
    expect(hidden.status).toBe(404)
  })

  it("la route d'image ne sert que les images raster communes, en ligne", async () => {
    const page = await world.newPage('Image pour éditeur')
    const image = (await up(world.editor, page)).body.id as string
    const pdf = (
      await up(world.editor, page, { content: Buffer.from('%PDF-1.4 test'), filename: 'note.pdf' })
    ).body.id as string

    const served = await send(world.context, world.reader, 'get', path(page, `/${image}/image`))
    const refused = await send(world.context, world.reader, 'get', path(page, `/${pdf}/image`))

    expect(served.status).toBe(200)
    expect(served.headers['content-disposition']).toContain('inline')
    expect(served.headers['x-content-type-options']).toBe('nosniff')
    expect(refused.status).toBe(404)
  })

  it("une pièce jointe d'une autre page n'est pas servie par cette page", async () => {
    const page = await world.newPage('Page A')
    const other = await world.newPage('Page B')
    const id = (await up(world.editor, other)).body.id as string

    const crossed = await send(world.context, world.owner, 'get', path(page, `/${id}/content`))

    expect(crossed.status).toBe(404)
  })

  describe('images du contenu', () => {
    it("une image désigne une image de la page : l'écriture refuse une pièce jointe inconnue, d'une autre page ou qui n'est pas une image", async () => {
      const page = await world.newPage('Écriture refusée')
      const other = await world.newPage('Autre page')
      const elsewhere = (await up(world.editor, other)).body.id as string
      const pdf = (
        await up(world.editor, page, { content: Buffer.from('%PDF-1.4 x'), filename: 'a.pdf' })
      ).body.id as string
      const unknown = '00000000-0000-7000-8000-000000000009'

      const refused = await Promise.all(
        [elsewhere, pdf, unknown].map((id) => put(world.editor, page, withImage(id))),
      )
      const own = (await up(world.editor, page)).body.id as string
      const accepted = await put(world.editor, page, withImage(own))

      expect(refused.map((response) => response.status)).toEqual([400, 400, 400])
      expect(accepted.status).toBe(200)
    })

    it("le document d'une connexion dont l'image est invalide est refusé à l'enregistrement : la page est signalée", async () => {
      const page = await world.newPage('Signalée')
      const open = await world.connect(world.editor, { pageId: page })
      open.setParagraphs('texte valide')
      await until(() => open.statuses.length > 0)
      await open.close()
      await until(
        async () =>
          (await world.context.prisma.page.findUniqueOrThrow({ where: { id: page } }))
            .contentText === 'texte valide',
      )
      const again = await world.connect(world.editor, { pageId: page })
      const json = again.json() as { content: object[] }
      json.content.push({
        type: 'image',
        attrs: { attachmentId: '00000000-0000-7000-8000-000000000009' },
      })
      const { prosemirrorJSONToYXmlFragment } = await import('@tiptap/y-tiptap')
      const { pageSchema } = await import('@jalon/editor/extensions')
      prosemirrorJSONToYXmlFragment(pageSchema(), json, again.doc.getXmlFragment('default'))
      await until(() => again.statuses.length > 0)
      await again.close()

      await until(
        async () =>
          (await world.context.prisma.page.findUniqueOrThrow({ where: { id: page } }))
            .contentFlagged,
      )
      const stored = await world.context.prisma.page.findUniqueOrThrow({ where: { id: page } })
      expect(stored.contentFlagged).toBe(true)
      expect(JSON.stringify(stored.contentJson)).not.toContain('image')
    })

    it("supprimer une pièce jointe encore affichée est refusé (409) ; une fois l'image retirée, la suppression passe", async () => {
      const page = await world.newPage('Suppression')
      const id = (await up(world.editor, page)).body.id as string
      await put(world.editor, page, withImage(id))

      const refused = await send(world.context, world.editor, 'delete', path(page, `/${id}`))
      await put(world.editor, page, { type: 'doc', content: [{ type: 'paragraph' }] })
      const removed = await send(world.context, world.editor, 'delete', path(page, `/${id}`))

      expect(refused.status).toBe(409)
      expect(refused.body).toMatchObject({ reason: 'attachment_in_use' })
      expect(removed.status).toBe(204)
      expect(await world.context.prisma.pageAttachment.count({ where: { id } })).toBe(0)
    })
  })

  describe('suppression et droits', () => {
    it("le déposant supprime la sienne ; un autre éditeur reçoit 403 ; qui détient page.delete supprime n'importe laquelle, avec une trace d'audit", async () => {
      const page = await world.newPage('Droits de suppression')
      const own = (await up(world.editor, page)).body.id as string
      const theirs = (await up(world.editor, page)).body.id as string
      const peer = await world.member('peer', 'space-member')

      const refused = await send(world.context, peer, 'delete', path(page, `/${theirs}`))
      const viewerRefused = await send(
        world.context,
        world.reader,
        'delete',
        path(page, `/${theirs}`),
      )
      const mine = await send(world.context, world.editor, 'delete', path(page, `/${own}`))
      const moderated = await send(world.context, world.owner, 'delete', path(page, `/${theirs}`))

      expect([refused.status, viewerRefused.status, mine.status, moderated.status]).toEqual([
        403, 403, 204, 204,
      ])
      expect(
        await world.context.prisma.auditEvent.count({
          where: { action: 'attachment.moderate', targetId: theirs },
        }),
      ).toBe(1)
      expect(
        await world.context.prisma.auditEvent.count({
          where: { action: 'attachment.moderate', targetId: own },
        }),
      ).toBe(0)
    })

    it('un espace archivé refuse les envois et les suppressions mais garde la lecture', async () => {
      const page = await world.newPage('Archivée')
      const id = (await up(world.editor, page)).body.id as string
      await send(world.context, world.owner, 'post', `/api/spaces/${world.spaceId}/archive`)
      try {
        const read = await send(world.context, world.reader, 'get', path(page, `/${id}/content`))
        const sent = await up(world.editor, page)
        const removed = await send(world.context, world.owner, 'delete', path(page, `/${id}`))

        expect(read.status).toBe(200)
        expect([sent.status, removed.status]).toEqual([409, 409])
        expect(sent.body).toMatchObject({ reason: 'space_archived' })
      } finally {
        await send(world.context, world.owner, 'post', `/api/spaces/${world.spaceId}/restore`)
      }
    })

    it("la purge d'une page archivée depuis plus de trente jours efface aussi ses fichiers", async () => {
      const page = await world.newPage('Purgée')
      await up(world.editor, page)
      const before = (await storedFiles()).length
      await send(world.context, world.owner, 'post', `/api/pages/${page}/archive`, {})

      const purged = await world.context.app
        .get(PageArchiveService)
        .purgeExpired(new Date(Date.now() + 31 * 24 * 60 * 60 * 1000))

      expect(purged).toBeGreaterThanOrEqual(1)
      expect((await storedFiles()).length).toBe(before - 1)
    })
  })
})
