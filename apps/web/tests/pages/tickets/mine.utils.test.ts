import { describe, expect, it } from 'vitest'

import { defaultsOf, viewOf, viewParamsOf } from '@/pages/tickets/mine/mine.utils'

describe('viewOf', () => {
  it('prend « assignés à moi » par défaut et sur une valeur inconnue', () => {
    expect(viewOf(new URLSearchParams())).toBe('assigned')
    expect(viewOf(new URLSearchParams('vue=zzz'))).toBe('assigned')
    expect(viewOf(new URLSearchParams('vue=following'))).toBe('following')
  })
})

describe('defaultsOf', () => {
  it('pose le filtre de la vue et écarte les tickets terminés', () => {
    expect(defaultsOf(new URLSearchParams('vue=created'))).toEqual({
      reporter: ['me'],
      category: ['todo', 'in_progress'],
      subtasks: true,
    })
    expect(defaultsOf(new URLSearchParams('vue=none')).assignee).toBeUndefined()
  })
})

describe('viewParamsOf', () => {
  it("reconnaît la vue qu'un filtre enregistré reproduit, sinon aucune", () => {
    expect(viewParamsOf({ assignee: ['me'] })).toEqual({ vue: 'assigned' })
    expect(viewParamsOf({ reporter: ['me'] })).toEqual({ vue: 'created' })
    expect(viewParamsOf({ watching: true })).toEqual({ vue: 'following' })
    expect(viewParamsOf({ priority: ['high'] })).toEqual({ vue: 'none' })
    expect(viewParamsOf({ assignee: ['me'], reporter: ['me'] })).toEqual({ vue: 'none' })
  })
})
