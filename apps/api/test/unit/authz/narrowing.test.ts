import type { PermissionKey } from '@jalon/shared'
import { describe, expect, it } from 'vitest'

import type { Snapshot } from '../../../src/authz/authz.types.js'
import {
  currentNarrowing,
  narrowRequest,
  narrowSnapshot,
  requestScope,
} from '../../../src/authz/narrowing.js'
import type { Narrowing } from '../../../src/authz/narrowing.js'

const keys = (...values: PermissionKey[]): ReadonlySet<PermissionKey> => new Set(values)

const snapshot: Snapshot = {
  instanceRoles: new Set(),
  instance: keys('instance.audit.read'),
  projects: new Map([
    ['p1', keys('project.read', 'issue.create', 'page.read')],
    ['p2', keys('project.read', 'issue.delete')],
  ]),
  spaces: new Map([
    ['s1', keys('page.read', 'page.edit')],
    ['s2', keys('page.read')],
  ]),
}

const narrowing = (change: Partial<Narrowing>): Narrowing => ({
  userId: 'sa',
  permissions: null,
  projects: null,
  spaces: null,
  ...change,
})

describe("restriction d'un jeton", () => {
  it('sans restriction, le jeu de clés est celui du compte', () => {
    expect(narrowSnapshot(snapshot, narrowing({}))).toEqual(snapshot)
  })

  it('croise les clés du compte et celles du jeton, sans jamais en ajouter', () => {
    const narrowed = narrowSnapshot(
      snapshot,
      narrowing({ permissions: keys('project.read', 'page.edit', 'issue.assign') }),
    )

    expect(narrowed.projects.get('p1')).toEqual(keys('project.read'))
    expect(narrowed.projects.get('p2')).toEqual(keys('project.read'))
    expect(narrowed.spaces.get('s1')).toEqual(keys('page.edit'))
    expect(narrowed.instance.size).toBe(0)
  })

  it('ne garde que les projets et les espaces du jeton', () => {
    const narrowed = narrowSnapshot(
      snapshot,
      narrowing({ projects: new Set(['p2']), spaces: new Set(['s1']) }),
    )

    expect([...narrowed.projects.keys()]).toEqual(['p2'])
    expect([...narrowed.spaces.keys()]).toEqual(['s1'])
    expect(narrowSnapshot(snapshot, narrowing({ projects: new Set() })).projects.size).toBe(0)
  })

  it('ne touche pas le jeu de départ', () => {
    narrowSnapshot(snapshot, narrowing({ permissions: keys('project.read') }))

    expect(snapshot.projects.get('p1')).toEqual(keys('project.read', 'issue.create', 'page.read'))
  })

  it("n'existe que dans le contexte d'une requête, et chaque requête a le sien", async () => {
    expect(currentNarrowing()).toBeNull()
    expect(() => narrowRequest(narrowing({}))).toThrow()

    const seen: (string | null)[] = []
    await Promise.all(
      ['a', 'b'].map(
        (userId) =>
          new Promise<void>((resolve) => {
            requestScope(null, null, () => {
              narrowRequest(narrowing({ userId }))
              setTimeout(
                () => {
                  seen.push(currentNarrowing()?.userId ?? null)
                  resolve()
                },
                userId === 'a' ? 10 : 1,
              )
            })
          }),
      ),
    )

    expect(seen.sort()).toEqual(['a', 'b'])
    expect(currentNarrowing()).toBeNull()
  })
})
