import { DEFAULT_HOME_LAYOUT } from '@jalon/shared'
import { describe, expect, it } from 'vitest'

import { parseActivityPage } from '@/schemas/overview/activity.schemas'
import { parseHome } from '@/schemas/overview/home.schemas'
import {
  parseBurndown,
  parseCumulativeFlow,
  parseCycleTime,
  parseReportsIndex,
  parseVelocity,
} from '@/schemas/overview/reports.schemas'

const EMPTY_HOME = {
  since: null,
  assigned: { total: 0, issues: [] },
  notifications: { unread: 0, pageMentions: 0, items: [] },
  watched: { total: 0, issues: [] },
  sprints: [],
  pages: { edited: [], starred: [] },
  recents: [],
}

describe("schémas de l'accueil, du flux et des rapports", () => {
  it("lit un accueil vide et refuse un bloc manquant ou une consultation d'un genre inconnu", () => {
    // Sans disposition ni blocs ajoutés, l'accueil se lit comme celui d'origine.
    expect(parseHome(EMPTY_HOME)).toEqual({
      ...EMPTY_HOME,
      layout: DEFAULT_HOME_LAYOUT,
      customised: false,
      due: null,
      filters: [],
    })
    const { watched: _watched, ...missing } = EMPTY_HOME

    expect(() => parseHome(missing)).toThrow()
    expect(() =>
      parseHome({ ...EMPTY_HOME, recents: [{ kind: 'epic', id: 'x', viewedAt: 'y' }] }),
    ).toThrow()
  })

  it("lit une page du flux et refuse un genre d'événement inconnu", () => {
    const event = {
      id: 'ic:1',
      kind: 'status_changed',
      at: '2026-11-03T10:00:00.000Z',
      actor: { id: 'u1', displayName: 'Camille' },
      project: { id: 'p1', key: 'ALP', name: 'Alpha' },
      issue: { key: 'ALP-1', number: 1, title: 'Un' },
      page: null,
      detail: { from: 'À faire', to: 'Terminé', name: null, excerpt: null },
    }

    expect(parseActivityPage({ events: [event], nextCursor: null }).events).toHaveLength(1)
    expect(() =>
      parseActivityPage({ events: [{ ...event, kind: 'inconnu' }], nextCursor: null }),
    ).toThrow()
  })

  it('lit chaque rapport tel que le serveur le sert', () => {
    expect(
      parseReportsIndex({ available: true, hasIssues: true, sprints: [], versions: [] }).available,
    ).toBe(true)
    expect(
      parseBurndown({
        sprint: {
          id: 's',
          name: 'Sprint 1',
          state: 'closed',
          startDate: '2026-11-02',
          endDate: null,
        },
        metric: 'points',
        committed: 11,
        days: [{ date: '2026-11-02', scope: 11, done: 0, remaining: 11, ideal: null }],
        changes: [],
        truncated: false,
      }).days[0]?.remaining,
    ).toBe(11)
    expect(parseVelocity({ sprints: [], average: null }).average).toBeNull()
    expect(
      parseCumulativeFlow({
        from: '2026-11-02',
        to: '2026-11-02',
        group: 'category',
        series: [{ key: 'todo', name: 'todo', category: 'todo' }],
        days: [{ date: '2026-11-02', counts: [2], total: 2 }],
      }).days[0]?.total,
    ).toBe(2)
    expect(
      parseCycleTime({
        from: 'a',
        to: 'b',
        truncated: false,
        stats: { count: 0, median: null, p85: null, min: null, max: null },
        points: [],
        distribution: [],
        withoutStart: 0,
      }).stats.median,
    ).toBeNull()
  })
})
