import { describe, expect, it } from 'vitest'

import { visibleSettingsSections } from '@/pages/projects/settings/settingsSections.utils'
import type { Project } from '@/types/projects/projects.types'

const projectWith = (permissions: Project['permissions']): Project => ({
  id: 'p1',
  key: 'ALP',
  name: 'Refonte du portail',
  description: '',
  category: null,
  lead: null,
  archivedAt: null,
  createdAt: '2026-04-02T09:00:00.000Z',
  sprintsEnabled: false,
  timeTrackingEnabled: false,
  entryTab: 'board',
  permissions,
})

const values = (project: Project): string[] =>
  visibleSettingsSections(project).map((section) => section.value)

describe('visibleSettingsSections', () => {
  it('ne laisse aux membres sans droit de gestion que la liste des membres', () => {
    expect(values(projectWith(['project.read']))).toEqual(['membres'])
  })

  it("ajoute chaque section dont la permission est détenue, dans l'ordre de la navigation", () => {
    expect(
      values(projectWith(['project.read', 'project.fields.manage', 'project.workflow.manage'])),
    ).toEqual(['membres', 'workflow', 'champs', 'gitlab'])
    expect(values(projectWith(['project.read', 'project.settings.manage']))).toEqual([
      'general',
      'membres',
      'gitlab',
    ])
  })

  it("ouvre la section GitLab avec l'un ou l'autre droit de gestion, pas avec les champs seuls", () => {
    expect(values(projectWith(['project.read', 'project.workflow.manage']))).toContain('gitlab')
    expect(values(projectWith(['project.read', 'project.settings.manage']))).toContain('gitlab')
    expect(values(projectWith(['project.read', 'project.fields.manage']))).not.toContain('gitlab')
  })

  it("ne montre la section des invités qu'avec la clé et l'accès invité de l'instance allumé", () => {
    const holder: Project = projectWith(['project.read', 'project.guests.manage'])

    expect(values(holder)).toEqual(['membres'])
    expect(visibleSettingsSections(holder, true).map((section) => section.value)).toEqual([
      'membres',
      'invites',
    ])
    expect(
      visibleSettingsSections(projectWith(['project.read']), true).map((section) => section.value),
    ).toEqual(['membres'])
  })
})
