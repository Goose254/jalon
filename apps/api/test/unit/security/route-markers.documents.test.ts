import 'reflect-metadata'
import { describe, expect, it } from 'vitest'

import { RequirePermission, resolveMarker } from '../../../src/security/route-markers.js'

const descriptor = (): PropertyDescriptor => ({ value: () => undefined })

describe('marqueurs de route : espace et page', () => {
  it("retrouve l'indication d'espace et de page posée sur le gestionnaire", () => {
    class Routes {
      @RequirePermission('space.settings.manage', { space: 'params.spaceId' })
      space(): void {}
      @RequirePermission('page.edit', { page: 'params.pageId' })
      page(): void {}
    }

    expect(resolveMarker(Routes.prototype.space)).toEqual({
      kind: 'permission',
      key: 'space.settings.manage',
      options: { space: 'params.spaceId' },
    })
    expect(resolveMarker(Routes.prototype.page)).toEqual({
      kind: 'permission',
      key: 'page.edit',
      options: { page: 'params.pageId' },
    })
  })

  it("refuse à la définition une clé qui n'est pas valide sur la ressource", () => {
    // Une clé d'espace seul ne vaut pas sur une page, qui peut vivre dans un projet.
    expect(() =>
      RequirePermission('space.settings.manage', { page: 'params.pageId' })({}, 'x', descriptor()),
    ).toThrow(TypeError)
    // Une clé de projet seul ne vaut pas sur un espace ni sur une page.
    expect(() =>
      RequirePermission('issue.create', { space: 'params.spaceId' })({}, 'x', descriptor()),
    ).toThrow(TypeError)
    expect(() =>
      RequirePermission('issue.create', { page: 'params.pageId' })({}, 'x', descriptor()),
    ).toThrow(TypeError)
    expect(() =>
      RequirePermission('instance.users.manage', { space: 'params.spaceId' })(
        {},
        'x',
        descriptor(),
      ),
    ).toThrow(TypeError)
    expect(() =>
      RequirePermission('page.read', { page: 'params.pageId' })({}, 'x', descriptor()),
    ).not.toThrow()
    expect(() =>
      RequirePermission('space.members.manage', { space: 'params.spaceId' })({}, 'x', descriptor()),
    ).not.toThrow()
  })

  it("refuse deux indications à la fois et une source qui n'est pas un paramètre du chemin", () => {
    expect(() =>
      RequirePermission('page.read', { space: 'params.spaceId', page: 'params.pageId' })(
        {},
        'x',
        descriptor(),
      ),
    ).toThrow(TypeError)
    expect(() =>
      RequirePermission('page.read', { project: 'params.projectId', space: 'params.spaceId' })(
        {},
        'x',
        descriptor(),
      ),
    ).toThrow(TypeError)
    expect(() =>
      RequirePermission('page.read', { page: 'body.pageId' })({}, 'x', descriptor()),
    ).toThrow(TypeError)
    expect(() =>
      RequirePermission('page.read', { space: 'params.spaceId', extra: 'x' } as never)(
        {},
        'x',
        descriptor(),
      ),
    ).toThrow(TypeError)
  })
})
