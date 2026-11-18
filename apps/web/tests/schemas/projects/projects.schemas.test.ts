import { describe, expect, it } from 'vitest'

import {
  createProjectFormSchema,
  parseMembers,
  parseProject,
  parseProjects,
} from '@/schemas/projects/projects.schemas'

const PROJECT = {
  id: 'p1',
  key: 'ALP',
  name: 'Refonte du portail',
  description: '',
  category: null,
  lead: { id: 'u1', displayName: 'Ada Admin' },
  archivedAt: null,
  createdAt: '2026-04-02T09:00:00.000Z',
  sprintsEnabled: false,
  permissions: ['project.read'],
}

describe('schémas des projets', () => {
  it('lit un projet et une liste de projets', () => {
    expect(parseProject(PROJECT).key).toBe('ALP')
    expect(parseProjects({ projects: [PROJECT] })).toHaveLength(1)
  })

  it("refuse une réponse qui n'a pas la forme attendue", () => {
    expect(() => parseProject({ ...PROJECT, key: 3 })).toThrow()
    expect(() => parseMembers({ members: [{ id: 'm1' }] })).toThrow()
  })

  it('lit un compte de service parmi les membres, avec son genre', () => {
    const member = {
      id: 'm1',
      principalType: 'service_account',
      kind: 'service_account',
      principalId: 'sa1',
      name: 'Intégration',
      email: null,
      active: true,
      memberCount: null,
      role: { id: 'r1', slug: 'project-member', name: 'Membre', isSystem: true },
      selfGranted: false,
      grantedAt: '2026-04-02T09:00:00.000Z',
    }

    expect(parseMembers({ members: [member] })[0]?.principalType).toBe('service_account')
    expect(() => parseMembers({ members: [{ ...member, principalType: 'robot' }] })).toThrow()
  })

  it('valide le formulaire de création avec le motif partagé de la clé', () => {
    const base = { name: 'Un projet', key: 'ALP', category: '', description: '' }

    expect(createProjectFormSchema.safeParse(base).success).toBe(true)
    expect(createProjectFormSchema.safeParse({ ...base, key: 'A' }).success).toBe(false)
    expect(createProjectFormSchema.safeParse({ ...base, key: '1AB' }).success).toBe(false)
    expect(createProjectFormSchema.safeParse({ ...base, key: 'abc' }).success).toBe(false)
    expect(createProjectFormSchema.safeParse({ ...base, name: '  ' }).success).toBe(false)
  })
})
