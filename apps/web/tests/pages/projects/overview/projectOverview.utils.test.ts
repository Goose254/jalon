import { describe, expect, it } from 'vitest'

import {
  assigneeTicketsPath,
  dueSoonTicketsPath,
  isLongDescription,
  overdueTicketsPath,
  sprintTimeLeft,
  stalledTicketsPath,
  statusTicketsPath,
  ticketsListPath,
} from '@/pages/projects/overview/projectOverview.utils'

const LIST = '/projets/p1/tickets'

describe('adresses de la liste des tickets', () => {
  it('montre toujours les sous-tâches, comptées par le tableau de bord', () => {
    expect(ticketsListPath('p1')).toBe(`${LIST}?subtasks=true`)
    expect(statusTicketsPath('p1', 's2')).toBe(`${LIST}?status=s2&subtasks=true`)
  })

  it('en retard : non terminés, échéance au plus tard hier, triés par échéance', () => {
    expect(overdueTicketsPath('p1', '2026-12-01')).toBe(
      `${LIST}?category=todo&category=in_progress&dueBefore=2026-11-30&sort=dueDate&order=asc&subtasks=true`,
    )
  })

  it("proches : d'aujourd'hui à dans sept jours", () => {
    expect(dueSoonTicketsPath('p1', '2026-12-28')).toBe(
      `${LIST}?category=todo&category=in_progress&dueAfter=2026-12-28&dueBefore=2027-01-04&sort=dueDate&order=asc&subtasks=true`,
    )
  })

  it('sans changement : en cours, dernière modification avant le jour du serveur, du plus ancien au plus récent', () => {
    expect(stalledTicketsPath('p1', '2026-11-26')).toBe(
      `${LIST}?category=in_progress&updatedBefore=2026-11-26&sort=updated&order=asc&subtasks=true`,
    )
  })

  it('par responsable, ou sans responsable', () => {
    expect(assigneeTicketsPath('p1', 'u1')).toBe(
      `${LIST}?assignee=u1&category=todo&category=in_progress&subtasks=true`,
    )
    expect(assigneeTicketsPath('p1', 'none')).toContain('assignee=none')
  })
})

describe('sprintTimeLeft', () => {
  it('dit les jours restants, le dernier jour, la fin dépassée ou son absence', () => {
    expect(sprintTimeLeft(4)).toEqual({ kind: 'left', days: 4 })
    expect(sprintTimeLeft(1)).toEqual({ kind: 'left', days: 1 })
    expect(sprintTimeLeft(0)).toEqual({ kind: 'lastDay' })
    expect(sprintTimeLeft(-2)).toEqual({ kind: 'over', days: 2 })
    expect(sprintTimeLeft(null)).toEqual({ kind: 'noEnd' })
  })
})

describe('isLongDescription', () => {
  it('replie un long texte ou plusieurs paragraphes, pas une phrase', () => {
    expect(isLongDescription('Reprise du portail des équipes.')).toBe(false)
    expect(isLongDescription('a'.repeat(281))).toBe(true)
    expect(isLongDescription('a\nb\nc\nd\ne')).toBe(true)
  })
})
