import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { useDocumentTitle } from '@/hooks/useDocumentTitle'

describe('useDocumentTitle', () => {
  it("pose le titre de la page suivi du nom de l'application", () => {
    renderHook(() => useDocumentTitle('Tickets - Refonte du portail'))

    expect(document.title).toBe('Tickets - Refonte du portail - Jalon')
  })

  it("se réduit au nom de l'application sans titre", () => {
    renderHook(() => useDocumentTitle(''))

    expect(document.title).toBe('Jalon')
  })
})
