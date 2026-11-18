import { describe, expect, it } from 'vitest'

import {
  CUSTOM_MAX_DAYS,
  EMPTY_NARROWING,
  customBounds,
  expiryIso,
  heldKeysOf,
  narrowingBody,
  targetsOf,
  tokenAreas,
} from '@/pages/admin/serviceAccounts/tokenForm.utils'
import type { AdminRole } from '@/types/admin/authz.types'
import type { ServiceAccountGrant } from '@/types/integrations/serviceAccounts.types'

const NOW = new Date(2026, 10, 18, 10, 0, 0)
const DAY = 24 * 60 * 60 * 1000

const grant = (over: Partial<ServiceAccountGrant>): ServiceAccountGrant => ({
  id: 'g',
  role: { id: 'r1', slug: 'project-member', name: 'Membre', isSystem: true },
  scopeType: 'project',
  project: { id: 'p1', key: 'ALP', name: 'Portail' },
  space: null,
  grantedAt: '2026-11-01T00:00:00.000Z',
  ...over,
})

describe('expiryIso', () => {
  it.each([30, 90, 180, 365] as const)('donne %s jours pour la durée %s', (days) => {
    const iso = expiryIso(String(days) as '30', '', NOW)

    expect(new Date(iso ?? '').getTime() - NOW.getTime()).toBe(days * DAY)
  })

  it('accepte une date libre dans les bornes, à la fin de la journée', () => {
    const { min } = customBounds(NOW)
    const iso = expiryIso('custom', min, NOW)

    expect(iso).not.toBeNull()
    expect(new Date(iso ?? '').getHours()).toBe(23)
  })

  it('refuse une date libre vide, passée ou au-delà de la limite', () => {
    const { max } = customBounds(NOW)

    expect(expiryIso('custom', '', NOW)).toBeNull()
    expect(expiryIso('custom', '2026-11-18', NOW)).toBeNull()
    expect(expiryIso('custom', '2099-01-01', NOW)).toBeNull()
    expect(expiryIso('custom', max, NOW)).not.toBeNull()
  })

  it('ne dépasse jamais un an, même à la date libre la plus lointaine', () => {
    const { max } = customBounds(NOW)
    const iso = expiryIso('custom', max, NOW) ?? ''
    const limit = new Date(NOW)
    limit.setFullYear(limit.getFullYear() + 1)

    expect(new Date(iso).getTime()).toBeLessThanOrEqual(limit.getTime())
    expect(CUSTOM_MAX_DAYS).toBeLessThan(365)
  })
})

describe('tokenAreas', () => {
  it("ne propose que les clés de projet et d'espace, jamais celles d'instance", () => {
    const keys = tokenAreas(null).flatMap((area) => area.keys.map((entry) => entry.key))

    expect(keys).toContain('project.read')
    expect(keys).toContain('space.settings.manage')
    expect(keys.some((key) => key.startsWith('instance.'))).toBe(false)
  })

  it('se limite aux clés que le compte détient quand elles sont connues', () => {
    const areas = tokenAreas(new Set(['project.read', 'issue.create']))

    expect(areas.flatMap((area) => area.keys.map((entry) => entry.key)).sort()).toEqual([
      'issue.create',
      'project.read',
    ])
  })
})

describe('narrowingBody', () => {
  it("n'envoie rien sans restriction ni liste vide", () => {
    expect(narrowingBody(EMPTY_NARROWING)).toEqual({})
    expect(
      narrowingBody({ ...EMPTY_NARROWING, limitPermissions: true, limitTargets: true }),
    ).toEqual({})
  })

  it('envoie les listes activées et non vides', () => {
    expect(
      narrowingBody({
        limitPermissions: true,
        permissions: new Set(['project.read']),
        limitTargets: true,
        projects: new Set(['p1']),
        spaces: new Set(['s1']),
      }),
    ).toEqual({ permissions: ['project.read'], projects: ['p1'], spaces: ['s1'] })
  })
})

describe('targetsOf et heldKeysOf', () => {
  it('dédouble les projets et les espaces des accords', () => {
    const grants = [
      grant({ id: 'a' }),
      grant({ id: 'b' }),
      grant({
        id: 'c',
        scopeType: 'space',
        project: null,
        space: { id: 's1', key: 'WIKI', name: 'Wiki' },
      }),
    ]

    expect(targetsOf(grants, 'project')).toHaveLength(1)
    expect(targetsOf(grants, 'space')).toEqual([{ id: 's1', key: 'WIKI', name: 'Wiki' }])
  })

  it('réunit les clés des rôles accordés, ou renvoie nul quand les rôles sont inconnus', () => {
    const roles: AdminRole[] = [
      {
        id: 'r1',
        slug: 'project-member',
        name: 'Membre',
        scope: 'project',
        isSystem: true,
        keys: ['project.read', 'issue.create'],
        grantCount: 1,
      },
    ]

    expect([...(heldKeysOf([grant({})], roles) ?? [])].sort()).toEqual([
      'issue.create',
      'project.read',
    ])
    expect(heldKeysOf([grant({})], undefined)).toBeNull()
  })
})
