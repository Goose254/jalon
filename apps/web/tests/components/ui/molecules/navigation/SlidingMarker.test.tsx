import { useState, type ReactElement } from 'react'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CounterTabs } from '@/components/ui/molecules/navigation/CounterTabs'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const Harness = (): ReactElement => {
  const [value, setValue] = useState<string>('list')

  return (
    <CounterTabs
      value={value}
      onChange={setValue}
      items={[
        { value: 'list', label: 'Utilisateurs' },
        { value: 'requests', label: 'Demandes' },
      ]}
    />
  )
}

/** Positions simulées : le conteneur à 0, l'onglet actif d'après son rang. */
const stubLayout = (): void => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: Element,
  ): DOMRect {
    if (this.getAttribute('role') === 'tablist') {
      return new DOMRect(0, 0, 400, 40)
    }
    if (this.getAttribute('role') === 'tab') {
      return this.textContent === 'Utilisateurs'
        ? new DOMRect(0, 0, 100, 40)
        : new DOMRect(124, 0, 140, 40)
    }

    return new DOMRect(0, 0, 0, 0)
  })
}

beforeEach(stubLayout)
afterEach(() => vi.restoreAllMocks())

describe('repère glissant des onglets', () => {
  it("se place sous l'onglet actif sans transition au premier affichage", () => {
    renderWithProviders(<Harness />)
    const list = screen.getByRole('tablist')

    expect(list.style.getPropertyValue('--jl-marker-x')).toBe('0px')
    expect(list.style.getPropertyValue('--jl-marker-w')).toBe('100px')
    expect(list).toHaveAttribute('data-marker', 'on')
  })

  it("rejoint le nouvel onglet quand on change d'onglet", async () => {
    renderWithProviders(<Harness />)
    const list = screen.getByRole('tablist')

    await userEvent.click(screen.getByRole('tab', { name: 'Demandes' }))

    expect(list.style.getPropertyValue('--jl-marker-x')).toBe('124px')
    expect(list.style.getPropertyValue('--jl-marker-w')).toBe('140px')
    expect(list).toHaveAttribute('data-marker-motion')
  })
})
