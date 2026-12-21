import { describe, expect, it } from 'vitest'

import { buildChips, moreFiltersCount } from '@/pages/projects/tickets/filters/activeFilters.utils'
import type { ChipLookup } from '@/pages/projects/tickets/filters/filters.types'

const LOOKUP: ChipLookup = {
  workflow: {
    types: [
      {
        id: 't1',
        name: 'Bug',
        icon: 'bug',
        color: 'red',
        isEpic: false,
        isSubtask: false,
        position: 0,
        issueCount: 0,
      },
    ],
    statuses: [{ id: 's1', name: 'En cours', category: 'in_progress', position: 0, issueCount: 0 }],
    transitions: [],
  },
  fields: [
    {
      id: 'f1',
      key: 'env',
      name: 'Environnement',
      kind: 'select',
      required: false,
      position: 0,
      typeIds: [],
      archived: false,
      options: [{ id: 'o1', label: 'Production', position: 0, archived: false }],
    },
  ],
  people: [{ id: 'p1', displayName: 'Sam Durand' }],
  projects: [],
  epics: [],
  versions: [
    {
      id: 'v1',
      name: '1.2',
      description: '',
      startDate: null,
      releaseDate: null,
      state: 'unreleased',
      releasedAt: null,
      totals: { issues: 0, points: 0, doneIssues: 0, donePoints: 0 },
    },
  ],
  sprints: [{ id: 'sp1', name: 'Sprint 4', state: 'active' }],
}

const text = (key: string, values?: Record<string, string>): string =>
  `${key}${values === undefined ? '' : `|${Object.values(values).join('|')}`}`

describe('buildChips', () => {
  it('nomme les identifiants connus et retire la valeur visée seulement', () => {
    const chips = buildChips({ status: ['s1', 's2'], assignee: ['me', 'p1'] }, LOOKUP, text)

    expect(chips.map((chip) => chip.text)).toEqual([
      'list.chips.status|En cours',
      'list.chips.status|s2',
      'list.chips.assignee|list.filters.me',
      'list.chips.assignee|Sam Durand',
    ])
    expect(chips[0]?.remove).toEqual({ status: ['s2'] })
    expect(chips[3]?.remove).toEqual({ assignee: ['me'] })
  })

  it('porte les champs personnalisés par leur option et les retire un à un', () => {
    const chips = buildChips({ cf: { env: 'o1', note: 'x' } }, LOOKUP, text)

    expect(chips[0]?.text).toBe('list.chips.custom|Environnement|Production')
    expect(chips[0]?.remove).toEqual({ cf: { note: 'x' } })
  })

  it("ne montre pas l'avancement quand les trois sont choisis", () => {
    expect(buildChips({ category: ['todo', 'in_progress', 'done'] }, LOOKUP, text)).toEqual([])
    expect(buildChips({ category: ['done'] }, LOOKUP, text)).toHaveLength(1)
  })
})

describe('buildChips : planification', () => {
  it('nomme la version et le sprint, ou dit « sans »', () => {
    const chips = buildChips({ version: ['v1', 'none'], sprint: ['sp1', 'none'] }, LOOKUP, text)

    expect(chips.map((chip) => chip.text)).toEqual([
      'list.chips.sprint|Sprint 4',
      'list.chips.sprint|list.chips.noSprint',
      'list.chips.version|1.2',
      'list.chips.version|list.chips.noVersion',
    ])
    expect(chips[2]?.remove).toEqual({ version: ['none'] })
  })

  it('porte la date de dernière modification et la retire seule', () => {
    const chips = buildChips({ updatedBefore: '2026-11-26' }, LOOKUP, text)

    expect(chips).toHaveLength(1)
    expect(chips[0]?.text.startsWith('list.chips.updatedBefore|')).toBe(true)
    expect(chips[0]?.remove).toEqual({ updatedBefore: undefined })
    expect(moreFiltersCount({ updatedBefore: '2026-11-26' })).toBe(1)
  })

  it('garde une pastille pour les tickets sans estimation, comme pour les estimés', () => {
    expect(buildChips({ hasPoints: false }, LOOKUP, text)[0]?.text).toBe('list.chips.notEstimated')
    expect(buildChips({ hasPoints: true }, LOOKUP, text)[0]?.text).toBe('list.chips.estimated')
  })
})

describe('moreFiltersCount', () => {
  it('compte les filtres du panneau, pas ceux de la barre', () => {
    expect(
      moreFiltersCount({
        status: ['s1'],
        q: 'x',
        priority: ['high'],
        cf: { a: '1', b: '2' },
        watching: true,
      }),
    ).toBe(4)
  })

  it('compte la version, le sprint et l estimation', () => {
    expect(moreFiltersCount({ version: ['v1'], sprint: ['none'], hasPoints: false })).toBe(3)
  })
})
