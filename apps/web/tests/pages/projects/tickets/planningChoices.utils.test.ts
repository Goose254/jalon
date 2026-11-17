import { describe, expect, it } from 'vitest'

import i18n from '@/i18n'
import type { PlanningChoicesInput } from '@/pages/projects/tickets/shared/planning.types'
import { planningChoices } from '@/pages/projects/tickets/shared/planningChoices.utils'
import type { Project } from '@/types/projects/projects.types'
import type { SprintChoice, Version } from '@/types/releases/releases.types'
import { project } from '@tests/e2e/support/projectsData'

const t = i18n.getFixedT('fr', 'tickets')

const version = (id: string, state: Version['state']): Version => ({
  id,
  name: `V${id}`,
  description: '',
  startDate: null,
  releaseDate: null,
  state,
  releasedAt: null,
  totals: { issues: 0, points: 0, doneIssues: 0, donePoints: 0 },
})

const sprints: SprintChoice[] = [
  { id: 'a', name: 'Sprint 4', state: 'active' },
  { id: 'p', name: 'Sprint 5', state: 'planned' },
  { id: 'c', name: 'Sprint 3', state: 'closed' },
]

const input = (over: Partial<PlanningChoicesInput> = {}): PlanningChoicesInput => ({
  project: project('p', 'ALP', 'Projet', { sprintsEnabled: true }) as unknown as Project,
  currentVersion: null,
  currentSprint: null,
  canSprint: true,
  isEpic: false,
  ...over,
})

const labels = (options: { label: string }[] | null): string[] | null =>
  options === null ? null : options.map((option) => option.label)

describe('planningChoices', () => {
  const versions = [version('1', 'unreleased'), version('2', 'released'), version('3', 'archived')]

  it('propose les versions à venir, et la version actuelle si elle est publiée', () => {
    expect(labels(planningChoices(t, input(), versions, sprints).versions)).toEqual([
      'Aucune version',
      'V1',
    ])
    expect(
      labels(
        planningChoices(
          t,
          input({ currentVersion: { id: '2', name: 'V2', state: 'released' } }),
          versions,
          sprints,
        ).versions,
      ),
    ).toEqual(['Aucune version', 'V1', 'V2 (publiée)'])
    expect(
      labels(
        planningChoices(
          t,
          input({ currentVersion: { id: '3', name: 'V3', state: 'archived' } }),
          versions,
          sprints,
        ).versions,
      ),
    ).toEqual(['Aucune version', 'V1', 'V3 (archivée)'])
  })

  it('propose les sprints actifs et planifiés, et le sprint actuel s il est clos', () => {
    expect(labels(planningChoices(t, input(), versions, sprints).sprints)).toEqual([
      'Aucun sprint',
      'Sprint 4 (actif)',
      'Sprint 5 (planifié)',
    ])
    expect(
      labels(
        planningChoices(
          t,
          input({ currentSprint: { id: 'c', name: 'Sprint 3', state: 'closed' } }),
          versions,
          sprints,
        ).sprints,
      ),
    ).toContain('Sprint 3 (clos)')
  })

  it('ne propose aucun sprint sans sprints, sans le droit, ou pour un epic', () => {
    const off = project('p', 'ALP', 'Projet', { sprintsEnabled: false }) as unknown as Project

    expect(planningChoices(t, input({ project: off }), versions, sprints).sprints).toBeNull()
    expect(planningChoices(t, input({ canSprint: false }), versions, sprints).sprints).toBeNull()
    expect(planningChoices(t, input({ isEpic: true }), versions, sprints).sprints).toBeNull()
  })
})
