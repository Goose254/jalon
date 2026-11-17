import { describe, expect, it } from 'vitest'

import {
  Authenticated,
  Internal,
  Public,
  RequirePermission,
  resolveMarker,
} from '../../../src/security/route-markers.js'
import { MarkedFixtureController } from '../../support/route-fixtures.js'

const handlerOf = (name: keyof MarkedFixtureController): object =>
  MarkedFixtureController.prototype[name]

describe('marqueurs de route', () => {
  it('retrouve le marqueur unique posé sur chaque gestionnaire', () => {
    expect(resolveMarker(handlerOf('open'))).toEqual({ kind: 'public', exposureId: 'EXP-90' })
    expect(resolveMarker(handlerOf('session'))).toEqual({ kind: 'authenticated' })
    expect(resolveMarker(handlerOf('internal'))).toEqual({ kind: 'internal' })
    expect(resolveMarker(handlerOf('permission'))).toEqual({
      kind: 'permission',
      key: 'issue.create',
      options: { project: 'params.projectId' },
    })
  })

  it('ne trouve aucun marqueur sur une méthode sans marqueur', () => {
    expect(resolveMarker(handlerOf('helper'))).toBeNull()
  })

  it('traite plusieurs marqueurs, même identiques, comme une absence de marqueur', () => {
    class Twice {
      @Authenticated()
      @Authenticated()
      same(): void {}
    }

    expect(resolveMarker(Twice.prototype.same)).toBeNull()
  })

  it("refuse à la définition un identifiant d'exposition mal formé", () => {
    const descriptor = (): PropertyDescriptor => ({ value: () => undefined })

    expect(() => Public('exp-1')({}, 'x', descriptor())).toThrow(TypeError)
    expect(() => Public('')({}, 'x', descriptor())).toThrow(TypeError)
    expect(() => Public('EXP-1')({}, 'x', descriptor())).toThrow(TypeError)
    expect(() => Public('EXP-12')({}, 'x', descriptor())).not.toThrow()
  })

  it('refuse à la définition une clé inconnue ou une indication de projet incohérente', () => {
    const descriptor = (): PropertyDescriptor => ({ value: () => undefined })
    const project = { project: 'params.projectId' }

    expect(() => RequirePermission('inconnue.cle' as never)({}, 'x', descriptor())).toThrow(
      TypeError,
    )
    expect(() => RequirePermission('issue.create')({}, 'x', descriptor())).toThrow(TypeError)
    expect(() =>
      RequirePermission('instance.users.manage', project)({}, 'x', descriptor()),
    ).toThrow(TypeError)
    expect(() =>
      RequirePermission('issue.create', { project: 'body.projectId' })({}, 'x', descriptor()),
    ).toThrow(TypeError)
    expect(() => RequirePermission('issue.create', project)({}, 'x', descriptor())).not.toThrow()
    expect(() => RequirePermission('instance.users.manage')({}, 'x', descriptor())).not.toThrow()
  })

  it('refuse un marqueur posé ailleurs que sur une méthode', () => {
    expect(() => Internal()({}, 'x', {})).toThrow(TypeError)
  })
})
