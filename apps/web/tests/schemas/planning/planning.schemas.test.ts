import { describe, expect, it } from 'vitest'

import { parseBacklog, parseBoard, parseTargetStatusIds } from '@/schemas/planning/board.schemas'
import { parsePlanningIssue } from '@/schemas/planning/planning.schemas'
import { parseSprintList, parseSprintReport } from '@/schemas/planning/sprints.schemas'
import { card, sprint } from '@tests/utils/planningFixtures'

const SPRINT = { ...sprint('s1', 'active'), startDate: '2026-11-02', endDate: '2026-11-16' }
const TOTALS = { issues: 1, points: 2 }

describe('parsePlanningIssue', () => {
  it('lit une carte et ignore les champs en plus', () => {
    const parsed = parsePlanningIssue({ ...card('a', 'todo'), description: null, extra: 1 })

    expect(parsed.key).toBe('A')
    expect('extra' in parsed).toBe(false)
  })

  it('refuse une carte sans rang', () => {
    const { rank: _rank, ...without } = card('a', 'todo')

    expect(() => parsePlanningIssue(without)).toThrow()
  })
})

describe('parseBoard et parseBacklog', () => {
  it('lisent le tableau et ses colonnes', () => {
    const board = parseBoard({
      sprintsEnabled: true,
      sprint: SPRINT,
      columns: [
        {
          status: { id: 's', name: 'À faire', category: 'todo', position: 1 },
          issues: [card('a', 's')],
          total: 1,
          points: 0,
          beyond: 0,
        },
      ],
    })

    expect(board.columns[0]!.issues).toHaveLength(1)
    expect(board.sprint?.name).toBe('Sprint s1')
  })

  it('lisent les groupes du backlog', () => {
    const backlog = parseBacklog({
      sprintsEnabled: false,
      groups: [
        {
          id: null,
          kind: 'backlog',
          sprint: null,
          issues: [],
          total: 0,
          points: 0,
          nextCursor: null,
        },
      ],
    })

    expect(backlog.groups[0]!.kind).toBe('backlog')
  })
})

describe('parseTargetStatusIds', () => {
  it('réduit les mouvements aux statuts visés', () => {
    expect(
      parseTargetStatusIds({
        transitions: [
          { id: 't', name: 'Démarrer', toStatus: { id: 's2', name: 'x', category: 'todo' } },
        ],
      }),
    ).toEqual(['s2'])
  })
})

describe('sprints', () => {
  it('lit la liste des sprints', () => {
    expect(parseSprintList({ enabled: true, sprints: [SPRINT] }).sprints).toHaveLength(1)
  })

  it('lit le rapport', () => {
    const report = parseSprintReport({
      sprint: SPRINT,
      committed: TOTALS,
      completed: TOTALS,
      carriedOver: { issues: 0, points: 0 },
      added: { issues: 0, points: 0 },
      removed: { issues: 0, points: 0 },
      issues: [
        {
          issueId: null,
          key: 'A-1',
          title: 'T',
          points: null,
          committed: true,
          present: true,
          done: true,
        },
      ],
      beyond: 0,
    })

    expect(report.issues[0]!.issueId).toBeNull()
  })
})
