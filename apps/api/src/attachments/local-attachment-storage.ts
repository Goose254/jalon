/*
 * Stockage sur disque : un fichier par pièce jointe sous `ATTACHMENTS_PATH`, rangé dans un sous-dossier de deux
 * caractères de sa clé aléatoire. Le chemin se calcule uniquement depuis une clé de forme fixe et reste sous la racine.
 */

// -- Imports bibliothèques --
import { createHash, randomBytes } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { mkdir, open, rm } from 'node:fs/promises'
import { dirname, resolve, sep } from 'node:path'
import { Transform } from 'node:stream'
import type { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'

import { Inject, Injectable, Logger } from '@nestjs/common'

// -- Imports internes --
import {
  AttachmentMissingError,
  AttachmentStorage,
  UploadTooLargeError,
} from './attachment-storage.js'
import type { StoredFile } from './attachment-storage.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'

const KEY_PATTERN = /^[0-9a-f]{32}$/

/** Octets du début du fichier gardés pour reconnaître son type. */
const HEAD_BYTES = 32

@Injectable()
export class LocalAttachmentStorage extends AttachmentStorage {
  private readonly logger = new Logger(LocalAttachmentStorage.name)
  private readonly root: string

  constructor(@Inject(APP_CONFIG) config: Pick<Env, 'ATTACHMENTS_PATH'>) {
    super()
    this.root = resolve(config.ATTACHMENTS_PATH)
  }

  async save(source: Readable, limit: number): Promise<StoredFile> {
    const key = randomBytes(16).toString('hex')
    const path = this.pathOf(key)
    await mkdir(dirname(path), { recursive: true })
    const hash = createHash('sha256')
    const head: Buffer[] = []
    let size = 0
    let headLength = 0
    // La taille se compte au fil du flux : un fichier trop gros s'arrête sans jamais être écrit en entier.
    const meter = new Transform({
      transform(chunk: Buffer, _encoding, done) {
        size += chunk.length
        if (size > limit) {
          done(new UploadTooLargeError())

          return
        }
        hash.update(chunk)
        if (headLength < HEAD_BYTES) {
          head.push(chunk.subarray(0, HEAD_BYTES - headLength))
          headLength += Math.min(chunk.length, HEAD_BYTES - headLength)
        }
        done(null, chunk)
      },
    })
    try {
      await pipeline(source, meter, createWriteStream(path, { flags: 'wx', mode: 0o600 }))
    } catch (error) {
      await rm(path, { force: true })
      throw error
    }

    return { key, size, sha256: hash.digest('hex'), head: Buffer.concat(head) }
  }

  async open(key: string): Promise<Readable> {
    try {
      const handle = await open(this.pathOf(key), 'r')

      return handle.createReadStream()
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
        throw new AttachmentMissingError()
      }
      throw error
    }
  }

  async remove(key: string): Promise<void> {
    try {
      await rm(this.pathOf(key), { force: true })
    } catch (error) {
      this.logger.warn(`Suppression impossible de la pièce jointe ${key} : ${String(error)}`)
    }
  }

  /** Chemin d'une clé ; une clé qui n'a pas la forme générée, ou dont le chemin sortirait de la racine, est refusée. */
  private pathOf(key: string): string {
    const path = resolve(this.root, key.slice(0, 2), key)
    if (!KEY_PATTERN.test(key) || !path.startsWith(this.root + sep)) {
      throw new Error('Clé de stockage invalide.')
    }

    return path
  }
}
