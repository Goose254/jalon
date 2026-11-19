import { describe, expect, it } from 'vitest'

import { frameOf } from '@/pages/spaces/sidebar/spaceFrame.utils'
import type { SpaceView } from '@/types/spaces/spaces.types'

const space = (over: Partial<SpaceView>): SpaceView => ({
  id: 's1',
  key: 'WIKI',
  name: 'Guide',
  description: '',
  projectId: null,
  archivedAt: null,
  createdAt: '2026-10-01T09:00:00.000Z',
  permissions: [],
  ...over,
})

describe('frameOf', () => {
  it('un espace autonome vit sous /espaces et a ses paramètres', () => {
    const frame = frameOf(space({}))

    expect(frame.rootPath).toBe('/espaces/WIKI')
    expect(frame.pagePath('p1')).toBe('/espaces/WIKI/pages/p1')
    expect(frame.settingsPath).toBe('/espaces/WIKI/parametres')
  })

  it("la base de connaissances s'affiche dans le projet, sans paramètres propres", () => {
    const frame = frameOf(space({ projectId: 'pr1' }))

    expect(frame.rootPath).toBe('/projets/pr1/documents')
    expect(frame.pagePath('p1')).toBe('/projets/pr1/documents/p1')
    expect(frame.settingsPath).toBeNull()
  })
})
