import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import {
  AttachmentMissingError,
  UploadTooLargeError,
} from '../../../src/attachments/attachment-storage.js'
import { LocalAttachmentStorage } from '../../../src/attachments/local-attachment-storage.js'

describe('stockage local des pièces jointes', () => {
  let root: string
  let storage: LocalAttachmentStorage

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'jalon-storage-'))
    storage = new LocalAttachmentStorage({ ATTACHMENTS_PATH: root })
  })

  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  const files = async (): Promise<string[]> =>
    (await readdir(root, { recursive: true, withFileTypes: true }))
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name)

  const read = async (stream: Readable): Promise<Buffer> => {
    const chunks: Buffer[] = []
    for await (const chunk of stream) {
      chunks.push(chunk as Buffer)
    }

    return Buffer.concat(chunks)
  }

  it('range le flux sous une clé générée et rend sa taille, son empreinte et ses premiers octets', async () => {
    const content = Buffer.from('a'.repeat(100))

    const stored = await storage.save(
      Readable.from([content.subarray(0, 40), content.subarray(40)]),
      1_000,
    )

    expect(stored.size).toBe(100)
    expect(stored.sha256).toBe('2816597888e4a0d3a36b82b83316ab32680eb8f00f8cd3b904d681246d285a0e')
    expect(stored.head).toEqual(content.subarray(0, 32))
    expect(stored.key).toMatch(/^[0-9a-f]{32}$/)
    expect(await read(await storage.open(stored.key))).toEqual(content)
    expect(await files()).toEqual([stored.key])
  })

  it('arrête au-delà de la limite, sans rien laisser sur le disque, et accepte la limite exacte', async () => {
    const chunks = (size: number): Readable =>
      Readable.from([Buffer.alloc(size / 2), Buffer.alloc(size / 2)])

    await expect(storage.save(chunks(200), 199)).rejects.toBeInstanceOf(UploadTooLargeError)
    expect(await files()).toEqual([])
    await expect(storage.save(chunks(200), 200)).resolves.toMatchObject({ size: 200 })
  })

  it('coupe un flux sans fin dès la limite, sans le lire en entier', async () => {
    let produced = 0
    const endless = new Readable({
      read() {
        produced += 1_000
        this.push(Buffer.alloc(1_000))
      },
    })

    await expect(storage.save(endless, 5_000)).rejects.toBeInstanceOf(UploadTooLargeError)
    expect(produced).toBeLessThan(200_000)
    expect(await files()).toEqual([])
  })

  it("n'écrit rien quand le flux échoue", async () => {
    const broken = new Readable({
      read() {
        this.destroy(new Error('coupure'))
      },
    })

    await expect(storage.save(broken, 1_000)).rejects.toThrow('coupure')
    expect(await files()).toEqual([])
  })

  it.each([
    '../../etc/passwd',
    '..',
    '/etc/passwd',
    'a'.repeat(31),
    `${'a'.repeat(31)}/`,
    `../${'a'.repeat(32)}`,
    `${'A'.repeat(32)}`,
    '',
    `${'a'.repeat(30)}..`,
  ])('refuse la clé %j : aucun chemin ne sort de la racine', async (key) => {
    await expect(storage.open(key)).rejects.toThrow('Clé de stockage invalide.')
    await expect(storage.remove(key)).resolves.toBeUndefined()
  })

  it('rend AttachmentMissingError pour une clé valide sans fichier', async () => {
    await expect(storage.open('a'.repeat(32))).rejects.toBeInstanceOf(AttachmentMissingError)
  })

  it('supprime un fichier, sans erreur pour un fichier déjà absent', async () => {
    const stored = await storage.save(Readable.from([Buffer.from('x')]), 10)

    await storage.remove(stored.key)
    await storage.remove(stored.key)

    expect(await files()).toEqual([])
  })

  it('une clé de même préfixe ne mène jamais au fichier d une autre', async () => {
    const stored = await storage.save(Readable.from([Buffer.from('secret')]), 10)
    const sibling = `${stored.key.slice(0, 2)}${'0'.repeat(30)}`

    await expect(storage.open(sibling)).rejects.toBeInstanceOf(AttachmentMissingError)
    expect(await readFile(join(root, stored.key.slice(0, 2), stored.key), 'utf8')).toBe('secret')
  })
})
