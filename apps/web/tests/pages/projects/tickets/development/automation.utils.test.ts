import { describe, expect, it } from 'vitest'

import { automationSourceOf } from '@/pages/projects/tickets/view/history/automation.utils'
import type { HistoryChange } from '@/types/issues/issues.types'

const SOURCE = {
  system: 'gitlab',
  mergeRequest: {
    iid: 12,
    title: 'ALP-2 Page de connexion',
    url: 'https://gitlab.example.com/m/12',
    repository: 'equipe/portail',
  },
}

const change = (over: Partial<HistoryChange>): HistoryChange => ({
  id: 'h1',
  field: 'status',
  before: { id: 's1', name: 'En cours' },
  after: { id: 's2', name: 'Terminé', source: SOURCE },
  actor: null,
  createdAt: '2026-11-17T08:00:00.000Z',
  ...over,
})

describe('automationSourceOf', () => {
  it("lit la merge request d'un changement de statut sans auteur", () => {
    expect(automationSourceOf(change({}))).toEqual({
      iid: 12,
      title: 'ALP-2 Page de connexion',
      url: 'https://gitlab.example.com/m/12',
      repository: 'equipe/portail',
      wipLimitExceeded: false,
    })
  })

  it("lit le dépassement de la limite d'en-cours que la règle a causé", () => {
    const after = { id: 's2', name: 'En cours', source: SOURCE, wipLimitExceeded: true }

    expect(automationSourceOf(change({ after }))?.wipLimitExceeded).toBe(true)
  })

  it('rend une adresse nulle quand elle est absente', () => {
    const source = { ...SOURCE, mergeRequest: { ...SOURCE.mergeRequest, url: undefined } }

    expect(automationSourceOf(change({ after: { name: 'Terminé', source } }))?.url).toBeNull()
  })

  it('ignore un changement fait par une personne, ou sur un autre champ', () => {
    expect(automationSourceOf(change({ actor: { id: 'u1', displayName: 'Ada' } }))).toBeNull()
    expect(automationSourceOf(change({ field: 'title' }))).toBeNull()
  })

  it.each([
    ['sans source', { name: 'Terminé' }],
    [
      "source d'un autre système",
      { name: 'Terminé', source: { system: 'jira', mergeRequest: SOURCE.mergeRequest } },
    ],
    ['sans merge request', { name: 'Terminé', source: { system: 'gitlab' } }],
    [
      'merge request illisible',
      { name: 'Terminé', source: { system: 'gitlab', mergeRequest: { iid: 'x' } } },
    ],
    ['valeur nulle', null],
    ['valeur textuelle', 'Terminé'],
  ])('ne plante pas et rend nul : %s', (_name: string, after: unknown) => {
    expect(automationSourceOf(change({ after }))).toBeNull()
  })
})
