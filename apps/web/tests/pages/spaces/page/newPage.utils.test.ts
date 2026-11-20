import { describe, expect, it } from 'vitest'

import { focusesTitle, NEW_PAGE_STATE } from '@/pages/spaces/page/newPage.utils'

describe('focusesTitle', () => {
  it("reconnaît l'état posé à l'ouverture d'une page créée, et rien d'autre", () => {
    expect(focusesTitle(NEW_PAGE_STATE)).toBe(true)
    expect(focusesTitle({ focusTitle: true })).toBe(true)
    expect(focusesTitle({ focusTitle: 'oui' })).toBe(false)
    expect(focusesTitle({})).toBe(false)
    expect(focusesTitle(null)).toBe(false)
    expect(focusesTitle(undefined)).toBe(false)
    expect(focusesTitle('focusTitle')).toBe(false)
  })
})
