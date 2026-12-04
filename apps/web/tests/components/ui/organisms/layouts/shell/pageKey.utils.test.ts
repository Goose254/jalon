// -- Imports bibliothèques --
import { describe, expect, it } from 'vitest'

// -- Imports internes --
import { pageKeyOf } from '@/components/ui/organisms/layouts/shell/pageKey.utils'

describe('pageKeyOf', (): void => {
  it("garde la même clé d'un onglet de projet à l'autre", (): void => {
    expect(pageKeyOf('/projets/JAL/tableau')).toBe(pageKeyOf('/projets/JAL/backlog'))
  })

  it('change de clé entre deux projets et entre deux pages', (): void => {
    expect(pageKeyOf('/projets/JAL/tableau')).not.toBe(pageKeyOf('/projets/OPS/tableau'))
    expect(pageKeyOf('/administration/roles')).not.toBe(pageKeyOf('/administration/groupes'))
  })

  it("garde la même clé d'une section du compte à l'autre", (): void => {
    expect(pageKeyOf('/compte/profil')).toBe('/compte')
    expect(pageKeyOf('/compte/securite')).toBe('/compte')
  })
})
