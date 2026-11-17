import * as encoding from 'lib0/encoding'
import { describe, expect, it } from 'vitest'
import * as Y from 'yjs'

import { DocumentSizes, syncUpdateOf } from '../../../src/collab/collab-limits.js'

const message = (type: number, step: number, payload: Uint8Array): Uint8Array => {
  const encoder = encoding.createEncoder()
  encoding.writeVarString(encoder, 'page')
  encoding.writeVarUint(encoder, type)
  encoding.writeVarUint(encoder, step)
  encoding.writeVarUint8Array(encoder, payload)

  return encoding.toUint8Array(encoder)
}

describe('syncUpdateOf', () => {
  it("lit la mise à jour d'une étape 2 ou d'une mise à jour, et rien d'autre", () => {
    const payload = new Uint8Array([9, 9, 9])

    expect(syncUpdateOf(message(0, 2, payload))).toEqual(payload)
    expect(syncUpdateOf(message(0, 1, payload))).toEqual(payload)
    expect(syncUpdateOf(message(0, 0, payload))).toBeNull()
    expect(syncUpdateOf(message(1, 2, payload))).toBeNull()
    expect(syncUpdateOf(new Uint8Array([255, 255]))).toBeNull()
  })
})

describe('DocumentSizes', () => {
  const update = (text: string): Uint8Array => {
    const source = new Y.Doc()
    source.getText('t').insert(0, text)

    return Y.encodeStateAsUpdate(source)
  }

  it("ne mesure le document qu'à l'approche du plafond", () => {
    const doc = new Y.Doc()
    const sizes = new DocumentSizes(500)

    expect(sizes.exceeds(doc, update('a'.repeat(100)))).toBe(false)
    expect(sizes.exceeds(doc, update('b'.repeat(2000)))).toBe(true)
  })

  it('une estimation par excès ne refuse pas à tort : la mesure exacte tranche', () => {
    const doc = new Y.Doc()
    const sizes = new DocumentSizes(300)
    const small = update('a')
    let refused = false
    for (let index = 0; index < 50; index += 1) {
      refused = refused || sizes.exceeds(doc, small)
    }

    expect(refused).toBe(false)
  })
})
