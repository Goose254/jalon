import { describe, expect, it } from 'vitest'

import { documentsRouteOf } from '@/router/documentsRoute'

describe('documentsRouteOf', () => {
  it('reconnaît un espace autonome, avec ou sans page ouverte, et décode la clé', () => {
    expect(documentsRouteOf('/espaces/WIKI')).toEqual({
      kind: 'space',
      spaceKey: 'WIKI',
      pageId: null,
    })
    expect(documentsRouteOf('/espaces/WIKI/pages/p1')).toEqual({
      kind: 'space',
      spaceKey: 'WIKI',
      pageId: 'p1',
    })
  })

  it("reconnaît la base de connaissances d'un projet", () => {
    expect(documentsRouteOf('/projets/pr1/documents')).toEqual({
      kind: 'project',
      projectId: 'pr1',
      pageId: null,
    })
    expect(documentsRouteOf('/projets/pr1/documents/p2')).toEqual({
      kind: 'project',
      projectId: 'pr1',
      pageId: 'p2',
    })
  })

  it('laisse tel quel tout le reste : liste des espaces, réglages, autres onglets, administration', () => {
    for (const path of [
      '/espaces',
      '/espaces/WIKI/parametres',
      '/espaces/WIKI/parametres/membres',
      '/projets/pr1/tickets',
      '/projets',
      '/administration/espaces',
    ]) {
      expect(documentsRouteOf(path), path).toBeNull()
    }
  })
})
