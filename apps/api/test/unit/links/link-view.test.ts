import { describe, expect, it } from 'vitest'

import { relationOf, toLinkView } from '../../../src/links/link-view.js'
import type { LinkEnd, LinkRow } from '../../../src/links/link.types.js'

const end = (id: string, projectId: string, key: string, number: number): LinkEnd => ({
  id,
  number,
  title: `Titre ${key}-${number}`,
  projectId,
  project: { key },
  status: { id: 's', name: 'À faire', category: 'todo' },
})

const row: LinkRow = {
  id: 'l1',
  type: 'blocks',
  sourceId: 'a',
  targetId: 'b',
  createdAt: new Date(0),
  source: end('a', 'pa', 'AA', 1),
  target: end('b', 'pb', 'BB', 2),
}

describe('sens des liens', () => {
  it.each([
    ['blocks', true, 'blocks'],
    ['blocks', false, 'blocked_by'],
    ['duplicates', true, 'duplicates'],
    ['duplicates', false, 'duplicated_by'],
    ['relates', true, 'relates'],
    ['relates', false, 'relates'],
  ] as const)('%s vu du côté source (%s) se lit %s', (type, outgoing, expected) => {
    expect(relationOf(type, outgoing)).toBe(expected)
  })
})

describe('lien vu depuis un ticket', () => {
  it("détaille l'autre ticket quand son projet est lisible, avec le bon sens de chaque côté", () => {
    expect(toLinkView(row, 'a', () => true)).toMatchObject({
      relation: 'blocks',
      issue: { visible: true, key: 'BB-2', title: 'Titre BB-2', number: 2, projectId: 'pb' },
    })
    expect(toLinkView(row, 'b', () => true)).toMatchObject({
      relation: 'blocked_by',
      issue: { visible: true, key: 'AA-1' },
    })
  })

  it("ne rend que `{ visible: false }` quand le projet de l'autre ticket est illisible", () => {
    const view = toLinkView(row, 'a', (projectId) => projectId === 'pa')

    expect(view.issue).toEqual({ visible: false })
    expect(JSON.stringify(view)).not.toContain('BB')
    expect(JSON.stringify(view)).not.toContain('Titre')
  })

  it('juge la lisibilité du projet du seul autre ticket', () => {
    const asked: string[] = []

    toLinkView(row, 'b', (projectId) => {
      asked.push(projectId)

      return true
    })

    expect(asked).toEqual(['pa'])
  })
})
