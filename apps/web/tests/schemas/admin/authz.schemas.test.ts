import { ROLE_SCOPES } from '@jalon/shared'
import { describe, expect, it } from 'vitest'
import { ZodError } from 'zod'

import { parseAdminProjects, parseGroupDetail, parseRoles } from '@/schemas/admin/authz.schemas'
import { GROUP_DETAIL, PROJECT_ALPHA, ROLES } from '@tests/utils/authzFixtures'

describe('schémas des accès', () => {
  it("lit les rôles, le détail d'un groupe et les projets", () => {
    expect(parseRoles({ roles: ROLES })).toHaveLength(3)
    expect(parseGroupDetail(GROUP_DETAIL).grants[0]?.project).toBeNull()
    expect(parseAdminProjects({ projects: [PROJECT_ALPHA] })[0]?.key).toBe('ALPHA')
  })

  it('accepte chaque portée de rôle du catalogue partagé, espace compris', () => {
    const roles = ROLE_SCOPES.map((scope, index) => ({ ...ROLES[0], id: `role-${index}`, scope }))

    expect(parseRoles({ roles }).map((role) => role.scope)).toEqual([...ROLE_SCOPES])
  })

  it("refuse une réponse qui n'a pas la forme attendue", () => {
    expect(() => parseRoles({ roles: [{ id: 'x' }] })).toThrow(ZodError)
    expect(() => parseAdminProjects({})).toThrow(ZodError)
  })
})
