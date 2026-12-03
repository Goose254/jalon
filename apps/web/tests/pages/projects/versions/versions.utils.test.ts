import { describe, expect, it } from 'vitest'

import {
  groupVersions,
  releaseNotesMarkdown,
  unfinishedOf,
} from '@/pages/projects/versions/versions.utils'
import type { Version, VersionSummary } from '@/types/releases/releases.types'

const version = (id: string, state: Version['state'], over: Partial<Version> = {}): Version => ({
  id,
  name: id,
  description: '',
  startDate: null,
  releaseDate: null,
  state,
  releasedAt: null,
  totals: { issues: 0, points: 0, doneIssues: 0, donePoints: 0 },
  ...over,
})

describe('groupVersions', () => {
  it('range par état : à venir par date de sortie, publiées par publication récente', () => {
    const groups = groupVersions([
      version('b', 'unreleased', { releaseDate: '2026-06-01' }),
      version('z', 'unreleased'),
      version('a', 'unreleased', { releaseDate: '2026-02-01' }),
      version('p1', 'released', { releasedAt: '2026-01-10T09:00:00.000Z' }),
      version('p2', 'released', { releasedAt: '2026-03-10T09:00:00.000Z' }),
      version('x', 'archived'),
    ])

    expect(groups.upcoming.map((item) => item.id)).toEqual(['a', 'b', 'z'])
    expect(groups.released.map((item) => item.id)).toEqual(['p2', 'p1'])
    expect(groups.archived.map((item) => item.id)).toEqual(['x'])
  })
})

describe('unfinishedOf', () => {
  it('donne ce qui reste, sans décimale parasite', () => {
    expect(unfinishedOf({ issues: 8, points: 13.3, doneIssues: 5, donePoints: 5.1 })).toEqual({
      issues: 3,
      points: 8.2,
    })
    expect(unfinishedOf({ issues: 2, points: 0, doneIssues: 2, donePoints: 0 })).toEqual({
      issues: 0,
      points: 0,
    })
  })
})

describe('releaseNotesMarkdown', () => {
  const type = (id: string, name: string) => ({
    id,
    name,
    icon: id,
    color: 'blue',
    isEpic: false,
    isSubtask: false,
  })
  const status = { id: 's', name: 'Terminé', category: 'done' as const }
  const summary: VersionSummary = {
    version: version('v', 'released'),
    gitlabReleaseSync: false,
    groups: [
      {
        type: type('story', 'Story'),
        total: 2,
        points: 5,
        beyond: 0,
        issues: [
          { id: '1', key: 'ALP-2', number: 2, title: 'Page de connexion', points: 3, status },
          { id: '2', key: 'ALP-5', number: 5, title: 'Mot de passe oublié', points: 2, status },
        ],
      },
      { type: type('task', 'Tâche'), total: 0, points: 0, beyond: 0, issues: [] },
      {
        type: type('bug', 'Bug'),
        total: 1,
        points: 0,
        beyond: 0,
        issues: [
          { id: '3', key: 'ALP-4', number: 4, title: "Erreur à l'export", points: null, status },
        ],
      },
    ],
  }

  it('écrit un titre par type et une ligne par ticket, sans les types vides', () => {
    expect(releaseNotesMarkdown(summary)).toBe(
      [
        '## Story',
        '',
        '- ALP-2 Page de connexion',
        '- ALP-5 Mot de passe oublié',
        '',
        '## Bug',
        '',
        "- ALP-4 Erreur à l'export",
      ].join('\n'),
    )
  })

  it('rend un texte vide quand aucun ticket', () => {
    expect(releaseNotesMarkdown({ ...summary, groups: [] })).toBe('')
  })
})
