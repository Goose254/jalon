import type { TicketContext } from '@/pages/projects/tickets/view/view.types'
import type { TicketTime, WorkLog } from '@/types/time/time.types'

export const TIME_PATH = '/api/projects/p1/issues/7/time'

export const entry = (over: Partial<WorkLog> = {}): WorkLog => ({
  id: 'w1',
  author: { id: 'u1', displayName: 'Ada Admin' },
  workedOn: '2026-12-09',
  minutes: 90,
  note: 'Revue du code',
  createdAt: '2026-12-09T10:00:00.000Z',
  updatedAt: '2026-12-09T10:00:00.000Z',
  editable: true,
  ...over,
})

export const ticketTime = (over: Partial<TicketTime> = {}): TicketTime => ({
  own: { estimateMinutes: 120, loggedMinutes: 90, remainingMinutes: 30 },
  subtasks: null,
  total: { estimateMinutes: 120, loggedMinutes: 90, remainingMinutes: 30 },
  scope: 'all',
  entries: [entry()],
  today: '2026-12-10',
  ...over,
})

/** Contexte minimal d'un ticket 7 du projet p1 ; les droits du projet sont donnés. */
export const timeContext = (permissions: string[], edit: boolean = false): TicketContext =>
  ({
    project: { id: 'p1', permissions, timeTrackingEnabled: true },
    issue: { id: 'i1', number: 7, archivedAt: null },
    access: { edit },
  }) as unknown as TicketContext
