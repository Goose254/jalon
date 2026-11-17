import { describe, expect, it } from 'vitest'

import type { GrantRow } from '../../../src/authz/authz.types.js'
import { buildSnapshot } from '../../../src/authz/snapshot.build.js'

const PROJECT = '00000000-0000-7000-8000-0000000000aa'

const row = (overrides: Partial<GrantRow>): GrantRow => ({
  roleSlug: 'project-member',
  roleScope: 'project',
  isSystem: true,
  roleKeys: [],
  scopeType: 'project',
  scopeId: PROJECT,
  ...overrides,
})

const build = (
  rows: GrantRow[],
): { snapshot: ReturnType<typeof buildSnapshot>; dropped: string[] } => {
  const dropped: string[] = []

  return { snapshot: buildSnapshot(rows, (reason) => dropped.push(reason)), dropped }
}

describe('construction du jeu de clés', () => {
  it('un rôle système tire ses clés du code : la liste stockée en base est ignorée', () => {
    const { snapshot, dropped } = build([
      row({ roleSlug: 'project-viewer', roleKeys: ['project.archive', 'project.members.manage'] }),
    ])

    expect([...(snapshot.projects.get(PROJECT) ?? [])]).toEqual(['project.read', 'page.read'])
    expect(dropped).toEqual([])
  })

  it('un rôle système inconnu du code est écarté et journalisé', () => {
    const { snapshot, dropped } = build([
      row({ roleSlug: 'project-god', roleKeys: ['project.read'] }),
      row({
        roleSlug: 'instance-root',
        roleScope: 'instance',
        scopeType: 'instance',
        scopeId: null,
      }),
    ])

    expect(snapshot.projects.size).toBe(0)
    expect(snapshot.instance.size).toBe(0)
    expect(dropped).toHaveLength(2)
  })

  it("un rôle système dont la portée en base n'est pas celle du code est écarté", () => {
    const { snapshot, dropped } = build([
      row({ roleSlug: 'instance-admin', roleScope: 'project', scopeType: 'project' }),
    ])

    expect(snapshot.projects.size).toBe(0)
    expect(dropped).toHaveLength(1)
  })

  it('un rôle personnalisé perd les clés inconnues ou hors portée, qui sont journalisées', () => {
    const { snapshot, dropped } = build([
      row({
        roleSlug: 'custom',
        isSystem: false,
        roleKeys: ['project.read', 'sprint.manage', 'inconnue.cle', 'instance.users.manage'],
      }),
    ])

    expect([...(snapshot.projects.get(PROJECT) ?? [])].sort()).toEqual([
      'project.read',
      'sprint.manage',
    ])
    expect(dropped).toHaveLength(1)
    expect(dropped[0]).toContain('inconnue.cle')
    expect(dropped[0]).toContain('instance.users.manage')
  })

  it("un rôle personnalisé d'instance n'accorde jamais une clé de projet", () => {
    const { snapshot } = build([
      row({
        roleSlug: 'custom',
        isSystem: false,
        roleScope: 'instance',
        scopeType: 'instance',
        scopeId: null,
        roleKeys: ['project.read', 'instance.audit.read'],
      }),
    ])

    expect([...snapshot.instance]).toEqual(['instance.audit.read'])
    expect(snapshot.projects.size).toBe(0)
  })

  it('écarte un accord incohérent : portée différente de celle du rôle, projet manquant ou superflu', () => {
    const { snapshot, dropped } = build([
      row({ scopeType: 'instance', scopeId: null }),
      row({ scopeId: null }),
      row({
        roleSlug: 'instance-admin',
        roleScope: 'instance',
        scopeType: 'instance',
        scopeId: PROJECT,
      }),
    ])

    expect(snapshot.instance.size + snapshot.projects.size).toBe(0)
    expect(dropped).toHaveLength(3)
  })

  it('réunit les clés de plusieurs accords sur le même projet et note les rôles tenus', () => {
    const { snapshot } = build([
      row({ roleSlug: 'project-viewer' }),
      row({ roleSlug: 'project-lead' }),
      row({
        roleSlug: 'instance-admin',
        roleScope: 'instance',
        scopeType: 'instance',
        scopeId: null,
      }),
    ])

    expect(snapshot.projects.get(PROJECT)?.has('sprint.manage')).toBe(true)
    expect(snapshot.instanceRoles.has('instance-admin')).toBe(true)
    expect(snapshot.instance.has('instance.users.manage')).toBe(true)
  })

  it("un accord d'espace alimente les clés de l'espace, sans toucher aux projets", () => {
    const SPACE = '00000000-0000-7000-8000-0000000000cc'
    const { snapshot, dropped } = build([
      row({ roleSlug: 'space-member', roleScope: 'space', scopeType: 'space', scopeId: SPACE }),
      row({ roleSlug: 'space-viewer', roleScope: 'space', scopeType: 'space', scopeId: SPACE }),
    ])

    expect([...(snapshot.spaces.get(SPACE) ?? [])].sort()).toEqual([
      'page.comment',
      'page.create',
      'page.edit',
      'page.read',
    ])
    expect(snapshot.projects.size).toBe(0)
    expect(dropped).toEqual([])
  })

  it("un accord d'espace sans espace, ou de portée différente de son rôle, est écarté", () => {
    const { snapshot, dropped } = build([
      row({ roleSlug: 'space-admin', roleScope: 'space', scopeType: 'space', scopeId: null }),
      row({ roleSlug: 'space-admin', roleScope: 'space', scopeType: 'project', scopeId: PROJECT }),
    ])

    expect(snapshot.spaces.size).toBe(0)
    expect(snapshot.projects.size).toBe(0)
    expect(dropped).toHaveLength(2)
  })
})
