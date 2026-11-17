// -- Imports bibliothèques --
import type { Readable } from 'node:stream'

/** Un fichier rangé : sa clé de stockage, sa taille, son empreinte SHA-256 et ses premiers octets, pour en reconnaître le type. */
export type StoredFile = { key: string; size: number; sha256: string; head: Buffer }

/** Le flux dépasse la taille permise. */
export class UploadTooLargeError extends Error {
  constructor() {
    super('Fichier trop volumineux.')
    this.name = 'UploadTooLargeError'
  }
}

/** La clé ne désigne plus aucun fichier. */
export class AttachmentMissingError extends Error {
  constructor() {
    super('Fichier absent du stockage.')
    this.name = 'AttachmentMissingError'
  }
}

/**
 * Le stockage des pièces jointes. Les fichiers sont rangés sous une clé générée ; le nom du client n'y entre jamais.
 */
export abstract class AttachmentStorage {
  /**
   * Écrit le flux sous une clé neuve. Dépasser `limit` octets interrompt l'écriture (`UploadTooLargeError`) ; en cas
   * d'échec, rien ne reste rangé.
   */
  abstract save(source: Readable, limit: number): Promise<StoredFile>

  /** Lit un fichier rangé ; `AttachmentMissingError` s'il n'existe plus. */
  abstract open(key: string): Promise<Readable>

  /** Supprime un fichier. Ne lève jamais : un échec est journalisé, un fichier déjà absent est sans effet. */
  abstract remove(key: string): Promise<void>
}
