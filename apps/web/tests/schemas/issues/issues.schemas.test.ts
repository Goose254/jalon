import { describe, expect, it } from 'vitest'

import {
  parseMissingFields,
  parseStaleCurrent,
  parseIssue,
  parseIssuePage,
} from '@/schemas/issues/issues.schemas'
import { parseLinks } from '@/schemas/issues/related.schemas'
import { issue, paragraph } from '@tests/e2e/support/ticketsData'

describe('schémas des tickets', () => {
  it('lit un ticket et sa description validée par le schéma partagé', () => {
    const parsed = parseIssue(issue('p', 'ABC-1', 1, 'T', { description: paragraph('Bonjour') }))

    expect(parsed.description?.content[0]).toMatchObject({ type: 'paragraph' })
  })

  it("refuse une description que le serveur n'aurait pas validée", () => {
    expect(() =>
      parseIssue(
        issue('p', 'ABC-1', 1, 'T', { description: { type: 'doc', content: [{ type: 'table' }] } }),
      ),
    ).toThrow()
  })

  it('lit une page avec son curseur', () => {
    expect(
      parseIssuePage({ issues: [issue('p', 'ABC-1', 1, 'T')], nextCursor: '1' }).nextCursor,
    ).toBe('1')
  })

  it("extrait le ticket courant d'un refus stale et les champs manquants", () => {
    expect(parseStaleCurrent({ reason: 'stale', current: issue('p', 'ABC-1', 1, 'T') })?.key).toBe(
      'ABC-1',
    )
    expect(parseStaleCurrent({ reason: 'stale' })).toBeNull()
    expect(parseMissingFields({ fields: ['a', 'b'] })).toEqual(['a', 'b'])
    expect(parseMissingFields({})).toEqual([])
  })

  it("lit un lien visible et un lien caché sans rien d'autre", () => {
    const links = parseLinks({
      links: [
        { id: '1', type: 'blocks', relation: 'blocks', createdAt: 'x', issue: { visible: false } },
      ],
    })

    expect(links[0]?.issue).toEqual({ visible: false })
  })
})
