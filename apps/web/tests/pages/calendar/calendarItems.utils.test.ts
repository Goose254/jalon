import { describe, expect, it } from 'vitest'

import { listHrefOf, toCalendarItem, withDueDate } from '@/pages/calendar/calendarItems.utils'
import type { CalendarData, CalendarIssue } from '@/types/calendar/calendar.types'

const issue = (
  id: string,
  dueDate: string | null,
  category: 'todo' | 'done' = 'todo',
): CalendarIssue =>
  ({
    id,
    key: `WEB-${id}`,
    number: Number(id),
    projectId: 'p1',
    title: `Ticket ${id}`,
    type: { id: 't', name: 'Tâche', icon: 'task', color: 'blue', isEpic: false, isSubtask: false },
    status: { id: 's', name: category === 'done' ? 'Terminé' : 'À faire', category },
    dueDate,
    startDate: null,
    epicColor: null,
    version: 1,
    editable: true,
  }) as CalendarIssue

const data = (issues: CalendarIssue[], undated: CalendarIssue[]): CalendarData =>
  ({
    from: '2026-11-30',
    to: '2027-01-03',
    today: '2026-12-10',
    total: issues.length,
    issues,
    undated: { total: undated.length, issues: undated },
    sprints: [],
    versions: [],
  }) as CalendarData

describe('calendarItems.utils', () => {
  it("marque en retard un ticket non terminé dont l'échéance est passée", () => {
    expect(toCalendarItem(issue('1', '2026-12-09'), '2026-12-10', null).overdue).toBe(true)
    expect(toCalendarItem(issue('2', '2026-12-10'), '2026-12-10', null).overdue).toBe(false)
    expect(toCalendarItem(issue('3', '2026-12-01', 'done'), '2026-12-10', null)).toMatchObject({
      overdue: false,
      done: true,
      href: '/projets/p1/tickets/3',
    })
  })

  it('déplace un ticket daté et sort un ticket de la liste « sans échéance »', () => {
    const before: CalendarData = data([issue('1', '2026-12-09')], [issue('2', null)])

    expect(withDueDate(before, issue('1', '2026-12-09'), '2026-12-20').issues[0]?.dueDate).toBe(
      '2026-12-20',
    )
    const after: CalendarData = withDueDate(before, issue('2', null), '2026-12-21')
    expect(after.issues.map((entry: CalendarIssue) => entry.id)).toEqual(['1', '2'])
    expect(after.undated).toEqual({ total: 0, issues: [] })
  })

  it("écrit l'adresse de la liste filtrée avec les paramètres de la liste", () => {
    expect(listHrefOf('/projets/p1', { category: ['todo', 'in_progress'], assignee: ['me'] })).toBe(
      '/projets/p1?category=todo&category=in_progress&assignee=me',
    )
    expect(listHrefOf('/projets/p1', {})).toBe('/projets/p1')
  })
})
