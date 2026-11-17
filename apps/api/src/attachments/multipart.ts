/*
 * Lecture d'un envoi multipart : un seul fichier, aucun autre champ. Le fichier est écrit au fil du flux par le
 * stockage, qui refuse au-delà de la taille permise ; rien n'est gardé en mémoire.
 */

// -- Imports bibliothèques --
import type { Readable } from 'node:stream'

import { BadRequestException, PayloadTooLargeException } from '@nestjs/common'
import busboy from 'busboy'
import type { Request } from 'express'

// -- Imports internes --
import { UploadTooLargeError } from './attachment-storage.js'
import type { AttachmentStorage, StoredFile } from './attachment-storage.js'
import { displayFileName } from './file-name.js'

export type Upload = { fileName: string; stored: StoredFile }

const invalid = (): BadRequestException => new BadRequestException('Requête invalide.')

const tooLarge = (): PayloadTooLargeException =>
  new PayloadTooLargeException('Fichier trop volumineux.')

/**
 * Reçoit l'unique fichier de la requête et le range. Une requête sans fichier, avec plusieurs fichiers ou avec un autre
 * champ est refusée (400), un fichier trop gros aussi (413) ; dans tous les cas rien ne reste rangé.
 */
export const receiveUpload = (
  request: Request,
  storage: AttachmentStorage,
  maxBytes: number,
): Promise<Upload> =>
  new Promise<Upload>((resolve, reject) => {
    let parser: busboy.Busboy
    try {
      parser = busboy({
        headers: request.headers,
        defParamCharset: 'utf8',
        limits: { files: 1, fields: 0, parts: 2, headerPairs: 20 },
      })
    } catch {
      reject(invalid())

      return
    }
    let saving: Promise<Upload> | null = null
    let file: Readable | null = null
    let settled = false

    // Un refus arrête la lecture (ce qui reste est jeté), détruit le flux en cours et efface ce qui a été rangé.
    const fail = (error: Error): void => {
      if (settled) {
        return
      }
      settled = true
      request.unpipe(parser)
      request.resume()
      file?.destroy(error)
      // La réponse ne part qu'une fois le rangement défait : un fichier écrit est effacé, un fichier interrompu s'efface seul.
      const cleaned =
        saving?.then(
          (upload) => storage.remove(upload.stored.key),
          () => undefined,
        ) ?? Promise.resolve()
      void cleaned.then(() => reject(error))
    }

    parser.on('file', (_field, stream, info) => {
      if (settled || saving !== null || info.filename === undefined || info.filename === '') {
        stream.resume()
        fail(invalid())

        return
      }
      file = stream
      // Détruit avant que le stockage ne le lise, le flux ne doit pas lever d'erreur non traitée.
      stream.on('error', () => undefined)
      const name = displayFileName(info.filename)
      saving = storage.save(stream, maxBytes).then((stored) => ({ fileName: name, stored }))
      saving.catch((error: unknown) => {
        fail(error instanceof UploadTooLargeError ? tooLarge() : invalid())
      })
    })
    for (const event of ['field', 'fieldsLimit', 'filesLimit', 'partsLimit'] as const) {
      parser.on(event, () => fail(invalid()))
    }
    parser.on('error', () => fail(invalid()))
    parser.on('close', () => {
      if (saving === null) {
        fail(invalid())

        return
      }
      void saving.then(
        (upload) => {
          if (!settled) {
            settled = true
            resolve(upload)
          }
        },
        () => undefined,
      )
    })
    request.on('close', () => {
      if (!request.complete) {
        fail(invalid())
      }
    })
    request.pipe(parser)
  })
