import type { Document } from '@hocuspocus/server'
import { describe, expect, it } from 'vitest'

import { imposeIdentity } from '../../../src/collab/collab-awareness.js'
import type { CollabContext } from '../../../src/collab/collab.types.js'

const context: CollabContext = {
  userId: 'user-1',
  sessionId: 's',
  displayName: 'Alice',
  color: '#112233',
  sequence: 0,
}

type Conn = object

const documentOf = (owned: Map<Conn, number[]>): Document =>
  ({
    getConnections: () => [...owned.keys()],
    getClients: (connection: Conn) => new Set(owned.get(connection) ?? []),
  }) as unknown as Document

describe('imposeIdentity', () => {
  it("remplace l'identité annoncée par celle du compte et ne garde que le curseur", () => {
    const mine: Conn = {}
    const states = new Map<number, Record<string, unknown>>([
      [
        1,
        {
          user: { userId: 'someone-else', name: 'Pirate' },
          cursor: { anchor: 1, head: 2 },
          junk: 'x',
        },
      ],
    ])

    imposeIdentity(documentOf(new Map([[mine, [1]]])), mine as never, context, states, new Set())

    expect(states.get(1)).toEqual({
      user: { userId: 'user-1', name: 'Alice', color: '#112233' },
      cursor: { anchor: 1, head: 2 },
    })
  })

  it('écarte un identifiant tenu par une autre connexion, et son retrait', () => {
    const mine: Conn = {}
    const other: Conn = {}
    const states = new Map<number, Record<string, unknown>>([[7, { user: {} }]])
    const removed = new Set([7])

    imposeIdentity(
      documentOf(
        new Map([
          [mine, [1]],
          [other, [7]],
        ]),
      ),
      mine as never,
      context,
      states,
      removed,
    )

    expect(states.size).toBe(0)
    expect(removed.size).toBe(0)
  })

  it("borne le nombre d'identifiants d'une connexion et la taille du curseur", () => {
    const mine: Conn = {}
    const states = new Map<number, Record<string, unknown>>([
      [1, { cursor: { anchor: 'x'.repeat(3000), head: 1 } }],
      [2, {}],
      [3, {}],
      [4, {}],
    ])

    imposeIdentity(documentOf(new Map([[mine, []]])), mine as never, context, states, new Set())

    expect([...states.keys()]).toEqual([1, 2])
    expect(states.get(1)).toEqual({ user: { userId: 'user-1', name: 'Alice', color: '#112233' } })
  })
})
