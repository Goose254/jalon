import { describe, expect, it } from 'vitest'

import {
  PERMISSION_KEYS,
  PERMISSION_SCOPES,
  PERMISSIONS,
  isPermissionKey,
  isValidInScope,
  scopesOf,
} from '../src/permissions.js'

describe('permissions', () => {
  it('chaque clé déclare au moins une portée connue', () => {
    for (const key of PERMISSION_KEYS) {
      const scopes = scopesOf(key)
      expect(scopes.length).toBeGreaterThan(0)
      for (const scope of scopes) {
        expect(PERMISSION_SCOPES).toContain(scope)
      }
    }
  })

  it('les clés sont uniques et au format domaine.action', () => {
    expect(new Set(PERMISSION_KEYS).size).toBe(PERMISSION_KEYS.length)
    for (const key of PERMISSION_KEYS) {
      expect(key).toMatch(/^[a-z]+(\.[a-z_]+)+$/)
    }
  })

  it('reconnaît uniquement les clés du catalogue', () => {
    expect(isPermissionKey('issue.create')).toBe(true)
    expect(isPermissionKey('issue.unknown')).toBe(false)
    expect(isPermissionKey('toString')).toBe(false)
    expect(isPermissionKey(42)).toBe(false)
  })

  it('valide une clé selon sa portée', () => {
    expect(isValidInScope('instance.users.manage', 'instance')).toBe(true)
    expect(isValidInScope('instance.users.manage', 'project')).toBe(false)
    expect(isValidInScope('instance.audit.read', 'instance')).toBe(true)
    expect(isValidInScope('instance.audit.read', 'space')).toBe(false)
    expect(isValidInScope('page.edit', 'space')).toBe(true)
    expect(isValidInScope('sprint.manage', 'space')).toBe(false)
  })

  it('expose le catalogue en lecture seule', () => {
    expect(Object.keys(PERMISSIONS)).toEqual([...PERMISSION_KEYS])
  })
})
