import { describe, expect, it } from 'vitest'

import { PERMISSION_KEYS, isValidInScope } from '../src/permissions.js'
import {
  INSTANCE_ADMIN_ROLE,
  SYSTEM_ROLES,
  SYSTEM_ROLE_SLUGS,
  checkRoleKeys,
  isRoleScope,
  isSystemRoleSlug,
  keysOfSystemRole,
  keysValidInScope,
  scopeOfSystemRole,
} from '../src/roles.js'

describe('rôles système', () => {
  it('définit les dix rôles attendus', () => {
    expect([...SYSTEM_ROLE_SLUGS]).toEqual([
      'instance-admin',
      'project-creator',
      'project-viewer',
      'project-member',
      'project-lead',
      'project-admin',
      'space-creator',
      'space-viewer',
      'space-member',
      'space-admin',
    ])
    expect(isSystemRoleSlug(INSTANCE_ADMIN_ROLE)).toBe(true)
    expect(isSystemRoleSlug('toString')).toBe(false)
    expect(isSystemRoleSlug('inconnu')).toBe(false)
  })

  it('chaque clé de chaque rôle appartient au catalogue et à la portée du rôle', () => {
    for (const slug of SYSTEM_ROLE_SLUGS) {
      const keys = keysOfSystemRole(slug)
      expect(keys.length).toBeGreaterThan(0)
      expect(new Set(keys).size).toBe(keys.length)
      for (const key of keys) {
        expect(PERMISSION_KEYS).toContain(key)
        expect(isValidInScope(key, scopeOfSystemRole(slug))).toBe(true)
      }
    }
  })

  it("l'administrateur de l'instance porte toutes les clés d'instance, et elles seulement", () => {
    expect([...keysOfSystemRole('instance-admin')].sort()).toEqual([
      'instance.audit.read',
      'instance.groups.manage',
      'instance.integrations.manage',
      'instance.projects.administer',
      'instance.projects.create',
      'instance.roles.manage',
      'instance.service_accounts.manage',
      'instance.settings.manage',
      'instance.spaces.create',
      'instance.users.manage',
    ])
  })

  it('le créateur de projets ne porte que la création', () => {
    expect([...keysOfSystemRole('project-creator')]).toEqual(['instance.projects.create'])
  })

  it("l'administrateur du projet porte toutes les clés de projet ; l'observateur ne lit que", () => {
    expect([...keysOfSystemRole('project-admin')].sort()).toEqual(
      [...keysValidInScope('project')].sort(),
    )
    expect([...keysOfSystemRole('project-viewer')]).toEqual(['project.read', 'page.read'])
  })

  it('chaque rôle de projet inclut la lecture, et les rôles montent en droits', () => {
    for (const slug of [
      'project-viewer',
      'project-member',
      'project-lead',
      'project-admin',
    ] as const) {
      expect(keysOfSystemRole(slug)).toContain('project.read')
    }
    const member = new Set(keysOfSystemRole('project-member'))
    expect(keysOfSystemRole('project-lead').filter((key) => !member.has(key))).toEqual([
      'issue.edit.any',
      'issue.assign',
      'issue.move',
      'issue.archive',
      'issue.time.manage',
      'project.time.report',
      'sprint.manage',
      'project.versions.manage',
      'page.delete',
      'page.comment.moderate',
    ])
    expect(keysOfSystemRole('project-member')).not.toContain('project.members.manage')
    expect(keysOfSystemRole('project-lead')).not.toContain('project.settings.manage')
  })

  it('les droits sur les tickets montent par rôle : le workflow et la suppression restent aux administrateurs', () => {
    const member = keysOfSystemRole('project-member')
    expect(member).toEqual(
      expect.arrayContaining(['issue.create', 'issue.edit.own', 'issue.transition']),
    )
    expect(member).not.toContain('issue.edit.any')
    expect(member).not.toContain('issue.assign')
    expect(member).not.toContain('issue.move')
    expect(keysOfSystemRole('project-lead')).toContain('issue.move')
    expect(keysOfSystemRole('project-viewer')).not.toContain('issue.move')
    for (const slug of ['project-viewer', 'project-member', 'project-lead'] as const) {
      const keys = keysOfSystemRole(slug)
      expect(keys).not.toContain('issue.delete')
      expect(keys).not.toContain('project.workflow.manage')
      expect(keys).not.toContain('project.fields.manage')
      expect(keys).not.toContain('project.templates.manage')
      expect(keys).not.toContain('project.automation.manage')
      expect(keys).not.toContain('project.recurrence.manage')
      expect(keys).not.toContain('project.mail.manage')
    }
    expect(keysOfSystemRole('project-admin')).toEqual(
      expect.arrayContaining([
        'issue.delete',
        'issue.move',
        'project.workflow.manage',
        'project.fields.manage',
        'project.templates.manage',
        'project.automation.manage',
        'project.recurrence.manage',
        'project.mail.manage',
      ]),
    )
  })

  it("les rôles d'espace montent en droits : l'observateur lit, l'administrateur porte toutes les clés d'espace", () => {
    expect([...keysOfSystemRole('space-creator')]).toEqual(['instance.spaces.create'])
    expect([...keysOfSystemRole('space-viewer')]).toEqual(['page.read'])
    expect(keysOfSystemRole('space-member')).not.toContain('page.restrict')
    expect(keysOfSystemRole('space-member')).not.toContain('space.members.manage')
    expect([...keysOfSystemRole('space-admin')].sort()).toEqual(
      [...keysValidInScope('space')].sort(),
    )
  })

  it('le catalogue des rôles reste en lecture seule pour les appelants usuels', () => {
    expect(Object.keys(SYSTEM_ROLES)).toEqual([...SYSTEM_ROLE_SLUGS])
  })
})

describe('validation des clés', () => {
  it('reconnaît les portées de rôle', () => {
    expect(isRoleScope('instance')).toBe(true)
    expect(isRoleScope('project')).toBe(true)
    expect(isRoleScope('space')).toBe(true)
    expect(isRoleScope('page')).toBe(false)
    expect(isRoleScope(1)).toBe(false)
  })

  it('sépare les clés valides des clés inconnues ou hors portée, sans doublon', () => {
    const result = checkRoleKeys('project', [
      'project.read',
      'project.read',
      'instance.users.manage',
      'inconnue.cle',
      42,
      'toString',
    ])

    expect(result.valid).toEqual(['project.read'])
    expect(result.rejected).toEqual(['instance.users.manage', 'inconnue.cle', 42, 'toString'])
  })

  it('accepte une liste vide', () => {
    expect(checkRoleKeys('instance', [])).toEqual({ valid: [], rejected: [] })
  })
})
