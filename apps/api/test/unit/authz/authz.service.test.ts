import { describe, expect, it } from 'vitest'

import type { GrantRow } from '../../../src/authz/authz.types.js'
import { INSTANCE_ADMIN_GRANT, SecurityDoubles } from '../../support/security-doubles.js'

const A = '00000000-0000-7000-8000-0000000000aa'
const B = '00000000-0000-7000-8000-0000000000bb'

const grant = (slug: string, scopeId: string): GrantRow => ({
  roleSlug: slug,
  roleScope: 'project',
  isSystem: true,
  roleKeys: [],
  scopeType: 'project',
  scopeId,
})

const world = (): SecurityDoubles => {
  const doubles = new SecurityDoubles()
  doubles.addUser({ id: 'admin' })
  doubles.addUser({ id: 'lead' })
  doubles.addUser({ id: 'viewer' })
  doubles.addUser({ id: 'off', status: 'deactivated' })
  doubles.addGrant('admin', INSTANCE_ADMIN_GRANT)
  doubles.addGrant('lead', grant('project-lead', A))
  doubles.addGrant('viewer', grant('project-viewer', B))
  doubles.addGrant('off', INSTANCE_ADMIN_GRANT)

  return doubles
}

describe('AuthzService', () => {
  const authz = world().asAuthzService()

  it("accorde une clé d'instance à qui la tient et la refuse aux autres", async () => {
    expect(await authz.check({ userId: 'admin' }, 'instance.users.manage')).toBe('allow')
    expect(await authz.check({ userId: 'lead' }, 'instance.users.manage')).toBe('forbidden')
  })

  it("une clé de projet sans ressource, ou d'instance avec ressource, est refusée", async () => {
    expect(await authz.check({ userId: 'lead' }, 'project.read')).toBe('forbidden')
    expect(await authz.check({ userId: 'admin' }, 'project.read')).toBe('forbidden')
    expect(await authz.check({ userId: 'lead' }, 'instance.users.manage', { projectId: A })).toBe(
      'forbidden',
    )
  })

  it("cache le projet à qui ne peut pas le lire, qu'il existe ou non", async () => {
    expect(await authz.check({ userId: 'viewer' }, 'project.read', { projectId: A })).toBe('hidden')
    expect(await authz.check({ userId: 'lead' }, 'project.read', { projectId: 'inconnu' })).toBe(
      'hidden',
    )
    expect(await authz.check({ userId: 'admin' }, 'project.read', { projectId: A })).toBe('hidden')
    expect(await authz.check({ userId: 'viewer' }, 'project.archive', { projectId: A })).toBe(
      'hidden',
    )
  })

  it('403 seulement pour qui lit le projet sans avoir la clé', async () => {
    expect(await authz.check({ userId: 'viewer' }, 'sprint.manage', { projectId: B })).toBe(
      'forbidden',
    )
    expect(await authz.check({ userId: 'lead' }, 'sprint.manage', { projectId: A })).toBe('allow')
    expect(await authz.check({ userId: 'lead' }, 'project.archive', { projectId: A })).toBe(
      'forbidden',
    )
  })

  it('refuse une clé hors catalogue, un compte inactif et un compte inconnu', async () => {
    expect(await authz.check({ userId: 'admin' }, 'inconnue.cle' as never)).toBe('forbidden')
    expect(await authz.check({ userId: 'off' }, 'instance.users.manage')).toBe('forbidden')
    expect(await authz.check({ userId: 'ghost' }, 'instance.users.manage')).toBe('forbidden')
  })

  it('liste les projets lisibles et les clés tenues', async () => {
    expect(await authz.readableProjectIds({ userId: 'lead' })).toEqual([A])
    expect(await authz.readableProjectIds({ userId: 'off' })).toEqual([])
    expect([...(await authz.keysAt({ userId: 'lead' }, { projectId: A }))]).toContain(
      'sprint.manage',
    )
    expect((await authz.keysAt({ userId: 'lead' }, { projectId: B })).size).toBe(0)
    expect(await authz.instancePermissions({ userId: 'admin' })).toEqual([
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

  it('remonte une panne de la base au lieu de répondre', async () => {
    const broken = world()
    broken.failGrants = true

    await expect(
      broken.asAuthzService().check({ userId: 'admin' }, 'instance.users.manage'),
    ).rejects.toThrow()
  })
})
