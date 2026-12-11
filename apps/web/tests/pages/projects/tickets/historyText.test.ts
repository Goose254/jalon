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
  it('dit un déplacement dans un autre projet, avec les valeurs abandonnées', () => {
    expect(
      describeChange(
        t,
        change(
          'project',
          { id: 'a', name: 'ABC-1' },
          { id: 'b', name: 'XYZ-4', dropped: [{ key: 'cible', name: 'Cible', value: 'Perdue' }] },
        ),
        fields,
      ),
    ).toEqual({
      summary: 'a déplacé le ticket dans un autre projet',
      detail: 'de ABC-1 à XYZ-4 ; Valeurs abandonnées : Cible = « Perdue »',
    })
    expect(
      describeChange(
        t,
        change('project', { id: 'a', name: 'ABC-1' }, { id: 'b', name: 'XYZ-4' }),
        fields,
      ).detail,
    ).toBe('de ABC-1 à XYZ-4')
  })

  it('nomme le lien « clone de » dans un lien ajouté', () => {
    expect(
      describeChange(
        t,
        change('link', null, { id: 'x', name: 'ABC-1', relation: 'clones' }),
        fields,
      ).summary,
    ).toBe('a ajouté un lien : Est un clone de ABC-1')
  })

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
    expect(describeChange(t, change('rank', null, 1), fields).summary).toBe('a modifié rank')
  })

  it('dit les champs de planification en français', () => {
    expect(describeChange(t, change('points', 3, 5.5), fields)).toEqual({
      summary: 'a changé les points',
      detail: 'De « 3 » à « 5,5 »',
    })
    expect(describeChange(t, change('points', null, 0), fields).detail).toBe('Défini sur « 0 »')
    expect(describeChange(t, change('fixVersion', null, { id: 'v', name: '1.2' }), fields)).toEqual(
      { summary: 'a changé la version', detail: 'Défini sur « 1.2 »' },
    )
    expect(
      describeChange(
        t,
        change('sprint', { id: 's1', name: 'Sprint 3' }, { id: 's2', name: 'Sprint 4' }),
        fields,
      ).detail,
    ).toBe('De « Sprint 3 » à « Sprint 4 »')
    expect(describeChange(t, change('startDate', null, '2026-03-03'), fields)).toEqual({
      summary: 'a changé la date de début',
      detail: 'Défini sur « 3 mars 2026 »',
    })
  })

  it("dit l'archivage et la restauration d'une personne, et l'archivage automatique sans auteur", () => {
    const by = { id: 'u1', displayName: 'Ada' }

    expect(describeChange(t, { ...change('archived', false, true), actor: by }, fields)).toEqual({
      summary: 'a archivé le ticket',
    })
    expect(describeChange(t, { ...change('archived', true, false), actor: by }, fields)).toEqual({
      summary: 'a restauré le ticket',
    })
    expect(describeChange(t, change('archived', false, true), fields)).toEqual({
      summary: 'Archivé automatiquement : ticket terminé depuis longtemps.',
      system: true,
    })
  })

  it('dit le geste sur le temps sans durée ni note, et sans auteur quand le serveur le tait', () => {
    const own: HistoryChange = {
      ...change('timeLog', null, 'added'),
      actor: { id: 'u1', displayName: 'Ada' },
    }
    expect(describeChange(t, own, fields)).toEqual({ summary: 'a saisi du temps' })
    expect(describeChange(t, change('timeLog', null, 'deleted'), fields)).toEqual({
      summary: 'Une saisie de temps a été supprimée.',
      system: true,
    })
  })

  it("rend l'estimation de temps en durée lisible", () => {
    expect(describeChange(t, change('timeEstimate', 90, 240), fields)).toEqual({
      summary: "a changé l'estimation de temps",
      detail: 'De « 1 h 30 » à « 4 h »',
    })
  })
})
