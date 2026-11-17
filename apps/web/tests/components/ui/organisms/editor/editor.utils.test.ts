import { describe, expect, it } from 'vitest'

import { normalizeSearch, snapshotOf, toHref } from '@/components/ui/organisms/editor/editor.utils'

describe('toHref', () => {
  it.each([
    ['https://example.com', 'https://example.com'],
    ['example.com/aide', 'https://example.com/aide'],
    ['ada@example.com', 'mailto:ada@example.com'],
    ['  mailto:ada@example.com ', 'mailto:ada@example.com'],
    ['javascript:alert(1)', 'javascript:alert(1)'],
  ])('%s devient %s', (input, expected) => {
    expect(toHref(input)).toBe(expected)
  })
})

describe('normalizeSearch', () => {
  it('ignore la casse et les accents', () => {
    expect(normalizeSearch('Éloïse')).toBe('eloise')
  })
})

describe('snapshotOf', () => {
  it('valide par le schéma partagé et détecte le vide', () => {
    expect(snapshotOf({ type: 'doc', content: [{ type: 'paragraph' }] })).toEqual({
      document: { type: 'doc', content: [{ type: 'paragraph' }] },
      empty: true,
    })
    expect(
      snapshotOf({
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'a' }] }],
      }).empty,
    ).toBe(false)
  })

  it('refuse un contenu que le schéma refuse, sans le réparer', () => {
    expect(snapshotOf({ type: 'doc', content: [{ type: 'table' }] })).toEqual({
      document: null,
      empty: false,
    })
  })
})
