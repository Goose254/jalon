import { describe, expect, it } from 'vitest'

import i18n from '@/i18n'
import { describeChange } from '@/pages/projects/tickets/view/history/historyText'
import type { FieldDefinition } from '@/types/issues/definitions.types'
import type { HistoryChange } from '@/types/issues/issues.types'
import { FIELDS } from '@tests/e2e/support/ticketsData'

const t = i18n.getFixedT('fr', 'tickets')
const fields = FIELDS as unknown as FieldDefinition[]
const change = (field: string, before: unknown, after: unknown): HistoryChange => ({
  id: 'h',
  field,
  before,
  after,
  actor: null,
  createdAt: '2026-11-16T10:00:00.000Z',
})

describe('describeChange', () => {
  it('dit les événements sans détail', () => {
    expect(describeChange(t, change('created', null, {}), fields).summary).toBe('a créé le ticket')
    expect(describeChange(t, change('description', {}, {}), fields)).toEqual({
      summary: 'a modifié la description',
    })
  })

  it("donne l'avant et l'après des champs simples", () => {
    expect(describeChange(t, change('title', 'A', 'B'), fields)).toEqual({
      summary: 'a modifié le titre',
      detail: 'De « A » à « B »',
    })
    expect(
      describeChange(t, change('assignee', null, { id: 'u', name: 'Sam' }), fields).detail,
    ).toBe('Défini sur « Sam »')
    expect(describeChange(t, change('dueDate', '2026-12-01', null), fields).detail).toBe(
      "Retiré (c'était « 1 décembre 2026 »)",
    )
    expect(describeChange(t, change('labels', ['a'], ['a', 'b']), fields).detail).toBe(
      'De « a » à « a, b »',
    )
  })

  it('nomme les champs personnalisés, les liens et les fichiers', () => {
    expect(describeChange(t, change('custom:estimation', null, 5), fields).summary).toBe(
      'a modifié le champ « Estimation »',
    )
    expect(
      describeChange(t, change('link', null, { name: 'ABC-2', relation: 'blocked_by' }), fields)
        .summary,
    ).toBe('a ajouté un lien : Est bloqué par ABC-2')
    expect(describeChange(t, change('attachment', { name: 'a.png' }, null), fields).summary).toBe(
      'a retiré le fichier a.png',
    )
  })

  it('retombe sur une phrase générique pour un champ inconnu', () => {
    expect(describeChange(t, change('sprint', null, 1), fields).summary).toBe('a modifié sprint')
  })
})
