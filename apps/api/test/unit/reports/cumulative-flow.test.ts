import { describe, expect, it } from 'vitest'

import { computeCumulativeFlow } from '../../../src/reports/engine/cumulative-flow.js'
import type { FlowDelta, FlowStatus } from '../../../src/reports/engine/cumulative-flow.js'

const statuses: FlowStatus[] = [
  { id: 's1', name: 'Backlog', category: 'todo' },
  { id: 's2', name: 'En cours', category: 'in_progress' },
  { id: 's3', name: 'Terminé', category: 'done' },
]

/*
 * Historique : l'état « Backlog » s'appelait « A faire » quand le premier ticket a été créé. Deux tickets existent avant
 * la période (un en « A faire », un en « En cours »), le 3 deux autres sont créés, le 4 un ticket passe de « A faire » à
 * « En cours », le 5 un ticket passe à « Terminé » puis un statut supprimé (« Revue », s9) cède ses tickets à « Terminé ».
 */
const deltas: FlowDelta[] = [
  { day: null, statusId: 's1', name: 'A faire', delta: 1 },
  { day: null, statusId: 's2', name: 'En cours', delta: 1 },
  { day: '2026-11-03', statusId: 's1', name: 'Backlog', delta: 2 },
  { day: '2026-11-04', statusId: 's1', name: 'Backlog', delta: -1 },
  { day: '2026-11-04', statusId: 's2', name: 'En cours', delta: 1 },
  { day: '2026-11-04', statusId: 's9', name: 'Revue', delta: 2 },
  { day: '2026-11-05', statusId: 's2', name: 'En cours', delta: -1 },
  { day: '2026-11-05', statusId: 's3', name: 'Terminé', delta: 1 },
  { day: '2026-11-05', statusId: 's9', name: 'Revue', delta: -2 },
  { day: '2026-11-05', statusId: 's3', name: 'Terminé', delta: 2 },
]

describe('flux cumulé', () => {
  it("par statut : la série suit l'identifiant, porte le nom actuel après un renommage, et garde un statut supprimé", () => {
    const flow = computeCumulativeFlow(deltas, statuses, '2026-11-02', '2026-11-05', 'status')

    expect(flow.series.map((entry) => entry.name)).toEqual([
      'Backlog',
      'En cours',
      'Terminé',
      'Revue',
    ])
    expect(flow.days.map((day) => [day.date, ...day.counts, day.total])).toEqual([
      ['2026-11-02', 1, 1, 0, 0, 2],
      ['2026-11-03', 3, 1, 0, 0, 4],
      ['2026-11-04', 2, 2, 0, 2, 6],
      ['2026-11-05', 2, 1, 3, 0, 6],
    ])
  })

  it('par catégorie : un statut supprimé compte comme « à faire »', () => {
    const flow = computeCumulativeFlow(deltas, statuses, '2026-11-02', '2026-11-05', 'category')

    expect(flow.series.map((entry) => entry.key)).toEqual(['todo', 'in_progress', 'done'])
    expect(flow.days.map((day) => day.counts)).toEqual([
      [1, 1, 0],
      [3, 1, 0],
      [4, 2, 0],
      [2, 1, 3],
    ])
  })

  it('reporte la veille sur les jours sans changement et additionne ce qui précède la période', () => {
    const flow = computeCumulativeFlow(deltas, statuses, '2026-11-04', '2026-11-06', 'category')

    expect(flow.days.map((day) => day.counts)).toEqual([
      [4, 2, 0],
      [2, 1, 3],
      [2, 1, 3],
    ])
  })
})
