import type { PermissionKey } from '@jalon/shared'
import { describe, expect, it } from 'vitest'

import { mayAssign, mayChange, mayEdit } from '../../../src/issues/issue-access.js'
import { mayTake } from '../../../src/issues/transition-access.js'

const keys = (...held: PermissionKey[]): ReadonlySet<PermissionKey> => new Set(held)
const ME = 'me'
const person = (id: string) => ({
  id,
  displayName: id,
  kind: 'person' as const,
  avatar: { kind: 'initials' as const },
})
const issue = (reporter: string | null, assignee: string | null) => ({
  reporter: reporter === null ? null : person(reporter),
  assignee: assignee === null ? null : person(assignee),
})

describe('droits de modification', () => {
  it('issue.edit.any modifie tout ticket, issue.edit.own seulement ceux dont on est le déclarant ou le responsable', () => {
    expect(mayEdit(keys('issue.edit.any'), ME, issue('a', 'b'))).toBe(true)
    expect(mayEdit(keys('issue.edit.own'), ME, issue(ME, null))).toBe(true)
    expect(mayEdit(keys('issue.edit.own'), ME, issue('a', ME))).toBe(true)
    expect(mayEdit(keys('issue.edit.own'), ME, issue('a', 'b'))).toBe(false)
    expect(mayEdit(keys('issue.edit.own'), ME, issue(null, null))).toBe(false)
    expect(mayEdit(keys('project.read'), ME, issue(ME, ME))).toBe(false)
  })

  it("assigner demande issue.assign, sauf à soi-même sur un ticket qu'on peut modifier", () => {
    expect(mayAssign(keys('issue.assign'), ME, 'autre', false)).toBe(true)
    expect(mayAssign(keys('issue.assign'), ME, null, false)).toBe(true)
    expect(mayAssign(keys(), ME, ME, true)).toBe(true)
    expect(mayAssign(keys(), ME, ME, false)).toBe(false)
    expect(mayAssign(keys(), ME, 'autre', true)).toBe(false)
    expect(mayAssign(keys(), ME, null, true)).toBe(false)
  })

  it("vérifie chaque champ changé : le responsable relève de l'assignation, le reste de la modification", () => {
    const own = keys('issue.edit.own')
    expect(mayChange(own, ME, issue(ME, null), ['title', 'priority'], undefined)).toBe(true)
    expect(mayChange(own, ME, issue(ME, null), ['title', 'assignee'], 'autre')).toBe(false)
    expect(mayChange(own, ME, issue(ME, null), ['title', 'assignee'], ME)).toBe(true)
    expect(mayChange(own, ME, issue('a', null), ['title'], undefined)).toBe(false)
    expect(mayChange(keys('issue.assign'), ME, issue('a', null), ['assignee'], 'autre')).toBe(true)
    expect(
      mayChange(keys('issue.assign'), ME, issue('a', null), ['assignee', 'title'], 'autre'),
    ).toBe(false)
    expect(mayChange(keys(), ME, issue('a', null), [], undefined)).toBe(true)
  })

  it('le sprint relève de sprint.manage, pas de la modification du ticket', () => {
    const edit = keys('issue.edit.any')
    expect(mayChange(edit, ME, issue('a', null), ['sprint'], undefined)).toBe(false)
    expect(mayChange(keys('sprint.manage'), ME, issue('a', null), ['sprint'], undefined)).toBe(true)
    expect(
      mayChange(keys('sprint.manage'), ME, issue('a', null), ['sprint', 'title'], undefined),
    ).toBe(false)
    expect(
      mayChange(
        keys('sprint.manage', 'issue.edit.any'),
        ME,
        issue('a', null),
        ['sprint', 'title'],
        undefined,
      ),
    ).toBe(true)
  })
})

describe('droit de passage', () => {
  it('sans rôle cité, tout détenteur de issue.transition passe', () => {
    expect(mayTake({ roleIds: [] }, keys('issue.transition'), new Set())).toBe(true)
    expect(mayTake({ roleIds: [] }, keys('project.read'), new Set())).toBe(false)
  })

  it("avec des rôles cités, il faut en tenir un ; l'administration du workflow passe toujours", () => {
    const transition = { roleIds: ['r1', 'r2'] }
    expect(mayTake(transition, keys('issue.transition'), new Set(['r2']))).toBe(true)
    expect(mayTake(transition, keys('issue.transition'), new Set(['r3']))).toBe(false)
    expect(mayTake(transition, keys('issue.transition'), new Set())).toBe(false)
    expect(mayTake(transition, keys('project.workflow.manage'), new Set())).toBe(true)
    expect(mayTake(transition, keys('project.read'), new Set(['r1']))).toBe(false)
  })
})
