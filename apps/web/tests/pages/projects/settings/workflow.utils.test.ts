import { describe, expect, it } from 'vitest'

import {
  namedRoles,
  sameRoles,
  sortedTransitions,
  transitionWarnings,
} from '@/pages/projects/settings/workflow/workflow.utils'
import type { GrantableRole } from '@/types/projects/projects.types'
import type { IssueStatus, Transition } from '@/types/workflow/workflow.types'

const status = (id: string, position: number): IssueStatus => ({
  id,
  name: id.toUpperCase(),
  category: 'todo',
  position,
  issueCount: 0,
  wipLimit: null,
})

const transition = (
  id: string,
  from: string | null,
  to: string,
  roleIds: string[] = [],
): Transition => ({ id, name: `t-${id}`, fromStatusId: from, toStatusId: to, roleIds })

const STATUSES = [status('a', 0), status('b', 1), status('c', 2)]

describe('transitionWarnings', () => {
  it('signale un statut sans passage entrant', () => {
    const warnings = transitionWarnings(STATUSES, [transition('1', 'a', 'b')])

    expect(warnings.map((warning) => warning.kind)).toEqual(['unreachable', 'unreachable'])
    expect(
      warnings.map((warning) => (warning.kind === 'unreachable' ? warning.status.id : '')),
    ).toEqual(['a', 'c'])
  })

  it('ne signale rien quand chaque statut est atteignable', () => {
    expect(
      transitionWarnings(STATUSES, [
        transition('1', null, 'a'),
        transition('2', null, 'b'),
        transition('3', 'a', 'c'),
      ]),
    ).toEqual([])
  })

  it("signale un passage restreint doublé par un passage ouvert depuis n'importe où", () => {
    const warnings = transitionWarnings(STATUSES, [
      transition('1', null, 'a'),
      transition('2', null, 'b'),
      transition('3', null, 'c'),
      transition('4', 'a', 'c', ['r1']),
    ])

    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toMatchObject({ kind: 'pointless', transition: { id: '4' } })
  })

  it('signale un passage restreint doublé par un passage ouvert depuis le même statut', () => {
    const warnings = transitionWarnings(STATUSES, [
      transition('1', null, 'a'),
      transition('2', null, 'b'),
      transition('3', 'a', 'c'),
      transition('4', 'a', 'c', ['r1']),
    ])

    expect(warnings.map((warning) => warning.kind)).toEqual(['pointless'])
  })

  it("ne signale pas un passage restreint quand l'ouvert part d'un autre statut", () => {
    expect(
      transitionWarnings(STATUSES, [
        transition('1', null, 'a'),
        transition('2', null, 'b'),
        transition('3', 'b', 'c'),
        transition('4', 'a', 'c', ['r1']),
      ]),
    ).toEqual([])
  })

  it('ne signale pas deux passages restreints entre eux', () => {
    expect(
      transitionWarnings(STATUSES, [
        transition('1', null, 'a'),
        transition('2', null, 'b'),
        transition('3', null, 'c', ['r1']),
        transition('4', 'a', 'c', ['r2']),
      ]),
    ).toEqual([])
  })
})

describe('sortedTransitions', () => {
  it("range par statut d'arrivée, puis de départ avec « n'importe quel statut » d'abord", () => {
    const sorted = sortedTransitions(
      [transition('x', 'b', 'c'), transition('y', 'a', 'b'), transition('z', null, 'c')],
      STATUSES,
    )

    expect(sorted.map((item) => item.id)).toEqual(['y', 'z', 'x'])
  })
})

describe('namedRoles', () => {
  const roles: GrantableRole[] = [
    { id: 'r1', slug: 'project-lead', name: 'Lead', isSystem: true, keys: [], grantable: true },
    { id: 'r2', slug: 'qa', name: 'Qualité', isSystem: false, keys: [], grantable: true },
  ]

  it('nomme les rôles système en français et garde le nom saisi des autres', () => {
    expect(namedRoles(['r1', 'r2'], roles)).toEqual({
      names: ['Chef de projet', 'Qualité'],
      unknown: 0,
    })
  })

  it('compte à part les rôles introuvables ou illisibles', () => {
    expect(namedRoles(['r1', 'r9'], roles)).toEqual({ names: ['Chef de projet'], unknown: 1 })
    expect(namedRoles(['r1'], null)).toEqual({ names: [], unknown: 1 })
  })
})

describe('sameRoles', () => {
  it("compare sans tenir compte de l'ordre", () => {
    expect(sameRoles(['a', 'b'], ['b', 'a'])).toBe(true)
    expect(sameRoles(['a'], ['a', 'b'])).toBe(false)
    expect(sameRoles([], [])).toBe(true)
  })
})
