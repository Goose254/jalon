import { describe, expect, it } from 'vitest'

import {
  parseEpicPage,
  parseRoadmap,
  parseSprintChoices,
  parseVersion,
  parseVersionIssuePage,
  parseVersionSummary,
  parseVersions,
} from '@/schemas/releases/releases.schemas'
import { issue } from '@tests/e2e/support/ticketsData'

const version = {
  id: 'v1',
  name: '1.1',
  description: '',
  startDate: '2026-11-02',
  releaseDate: null,
  state: 'unreleased',
  releasedAt: null,
  totals: { issues: 3, points: 8, doneIssues: 1, donePoints: 3 },
}

const epic = {
  id: 'e1',
  key: 'ALP-1',
  number: 1,
  title: 'Refonte',
  status: { id: 's', name: 'En cours', category: 'in_progress' },
  assignee: null,
  startDate: null,
  dueDate: '2026-12-18',
  progress: { total: 4, todo: 2, inProgress: 1, done: 1, points: { total: 16, done: 3 } },
}

describe('schémas des versions et des epics', () => {
  it('lit une version et la liste des versions', () => {
    expect(parseVersion(version).totals.donePoints).toBe(3)
    expect(parseVersions({ versions: [version] })).toHaveLength(1)
  })

  it("refuse une version d'un état inconnu", () => {
    expect(() => parseVersion({ ...version, state: 'draft' })).toThrow()
  })

  it('lit une page de tickets de version avec les champs de planification', () => {
    const page = parseVersionIssuePage({
      issues: [issue('p', 'ABC-1', 1, 'T', { points: 3 })],
      total: 1,
      nextCursor: null,
    })

    expect(page.issues[0]?.points).toBe(3)
    expect(page.total).toBe(1)
  })

  it('lit le résumé de livraison par type', () => {
    const summary = parseVersionSummary({
      version,
      gitlabReleaseSync: true,
      groups: [
        {
          type: { id: 't', name: 'Story', icon: 'story', color: 'green', isEpic: false },
          total: 1,
          points: 3,
          beyond: 0,
          issues: [
            {
              id: 'i',
              key: 'ABC-1',
              number: 1,
              title: 'T',
              points: null,
              status: { id: 's', name: 'Terminé', category: 'done' },
            },
          ],
        },
      ],
    })

    expect(summary.groups[0]?.issues[0]?.key).toBe('ABC-1')
    expect(summary.gitlabReleaseSync).toBe(true)
  })

  it('lit les epics, la feuille de route et les sprints', () => {
    expect(parseEpicPage({ epics: [epic], total: 1, beyond: 0 }).epics[0]?.progress.done).toBe(1)
    expect(
      parseRoadmap({ epics: [epic], total: 1, beyond: 0, versions: [version] }).versions,
    ).toHaveLength(1)
    expect(
      parseSprintChoices({
        enabled: true,
        sprints: [{ id: 's', name: 'Sprint 4', state: 'active', totals: {} }],
      }),
    ).toEqual([{ id: 's', name: 'Sprint 4', state: 'active' }])
  })
})
