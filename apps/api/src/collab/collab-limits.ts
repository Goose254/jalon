/*
 * Contrôle de taille des messages de synchronisation. La taille d'une mise à jour est lue dans le message ; celle
 * du document n'est mesurée qu'à l'approche du plafond, en appliquant la mise à jour à une copie, pour qu'un
 * document ordinaire ne paie rien par message.
 */

// -- Imports bibliothèques --
import * as decoding from 'lib0/decoding'
import * as Y from 'yjs'

/** Types de message de Hocuspocus et de y-protocols qui portent un état ou une mise à jour. */
const MESSAGE_SYNC = 0
const SYNC_STEP2 = 1
const SYNC_UPDATE = 2

/** La mise à jour portée par un message de synchronisation (étape 2 ou mise à jour), ou `null` pour tout autre message. */
export const syncUpdateOf = (message: Uint8Array): Uint8Array | null => {
  try {
    const decoder = decoding.createDecoder(message)
    decoding.readVarString(decoder)
    if (decoding.readVarUint(decoder) !== MESSAGE_SYNC) {
      return null
    }
    const step = decoding.readVarUint(decoder)

    return step === SYNC_STEP2 || step === SYNC_UPDATE ? decoding.readVarUint8Array(decoder) : null
  } catch {
    return null
  }
}

/** Taille en octets de l'état du document une fois la mise à jour appliquée, mesurée sur une copie. */
export const sizeAfter = (document: Y.Doc, update: Uint8Array): number => {
  const copy = new Y.Doc()
  try {
    Y.applyUpdate(copy, Y.encodeStateAsUpdate(document))
    Y.applyUpdate(copy, update)

    return Y.encodeStateAsUpdate(copy).byteLength
  } finally {
    copy.destroy()
  }
}

/**
 * Suivi de la taille d'un document : une estimation par excès (taille chargée plus mises à jour reçues) qui ne
 * déclenche la mesure exacte qu'au-delà du plafond.
 */
export class DocumentSizes {
  private readonly estimates = new WeakMap<Y.Doc, number>()

  constructor(private readonly maxBytes: number) {}

  /** Vrai quand l'état du document dépasserait le plafond une fois la mise à jour appliquée. */
  exceeds(document: Y.Doc, update: Uint8Array): boolean {
    const known = this.estimates.get(document) ?? Y.encodeStateAsUpdate(document).byteLength
    const estimate = known + update.byteLength
    if (estimate <= this.maxBytes) {
      this.estimates.set(document, estimate)

      return false
    }
    const exact = sizeAfter(document, update)
    this.estimates.set(document, exact)

    return exact > this.maxBytes
  }
}
