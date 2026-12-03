import { AVATAR_PRESETS } from '@jalon/shared'
import { fireEvent } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { PresetAvatar } from '@/components/ui/atoms/avatars/PresetAvatar'
import { PRESET_DEFINITIONS } from '@/components/ui/atoms/constants/avatarPresets.constants'
import { UserAvatar } from '@/components/ui/atoms/feedback/UserAvatar'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const rootText = (container: HTMLElement): string | null | undefined =>
  container.querySelector('.mantine-Avatar-root')?.textContent

const person = {
  id: '0194a000-0000-7000-8000-000000000001',
  displayName: 'Sophie Bernard',
}

describe("avatar d'après la référence de compte", () => {
  it('dessine chaque image intégrée de la liste fermée, décorative, sans couleur ni adresse en dur', () => {
    for (const preset of AVATAR_PRESETS) {
      const { container, unmount } = renderWithProviders(<PresetAvatar preset={preset} />)
      const svg = container.querySelector('svg')

      expect(svg, preset).toHaveAttribute('data-preset', preset)
      expect(svg, preset).toHaveAttribute('aria-hidden', 'true')
      expect(container.querySelectorAll('path').length, preset).toBeGreaterThan(0)
      expect(svg?.outerHTML, preset).not.toMatch(/#[0-9a-f]{3,6}|https?:/i)
      unmount()
    }
    expect(Object.keys(PRESET_DEFINITIONS).sort()).toEqual([...AVATAR_PRESETS].sort())
  })

  it("montre l'image intégrée à la place des initiales", () => {
    const { container } = renderWithProviders(
      <UserAvatar person={{ ...person, avatar: { kind: 'preset', preset: 'orbit' } }} />,
    )

    expect(container.querySelector('[data-preset="orbit"]')).not.toBeNull()
    expect(rootText(container)).toBe('')
  })

  it("fabrique l'adresse de l'image déposée depuis l'identifiant et la version, sous les initiales", () => {
    const { container } = renderWithProviders(
      <UserAvatar person={{ ...person, avatar: { kind: 'image', version: 3 } }} />,
    )

    expect(container.querySelector('img')).toHaveAttribute('src', `/api/avatars/${person.id}?v=3`)
    expect(container.querySelector('img')).toHaveAttribute('alt', '')
    expect(rootText(container)).toBe('SB')
  })

  it("une fois chargée, l'image remplace les initiales", () => {
    const { container } = renderWithProviders(
      <UserAvatar person={{ ...person, avatar: { kind: 'image', version: 1 } }} />,
    )

    fireEvent.load(container.querySelector('img') as HTMLImageElement)

    expect(container.querySelector('img')).not.toBeNull()
    expect(rootText(container)).toBe('')
  })

  it("retombe sur les initiales quand l'image ne se charge pas, sans changer le disque", () => {
    const { container } = renderWithProviders(
      <UserAvatar person={{ ...person, avatar: { kind: 'image', version: 1 } }} />,
    )
    const root = container.querySelector('.mantine-Avatar-root') as HTMLElement

    fireEvent.error(container.querySelector('img') as HTMLImageElement)

    expect(container.querySelector('img')).toBeNull()
    expect(rootText(container)).toBe('SB')
    expect(container.querySelector('.mantine-Avatar-root')).toBe(root)
  })

  it("garde les initiales sans identifiant pour l'image, et l'icône d'une application", () => {
    const orphan = renderWithProviders(
      <UserAvatar
        person={{ displayName: 'Sophie Bernard', avatar: { kind: 'image', version: 1 } }}
      />,
    )
    expect(orphan.container.querySelector('img')).toBeNull()
    expect(rootText(orphan.container)).toBe('SB')
    orphan.unmount()

    const robot = renderWithProviders(
      <UserAvatar
        person={{ ...person, kind: 'service_account', avatar: { kind: 'image', version: 1 } }}
      />,
    )
    expect(robot.container.querySelector('img')).toBeNull()
    expect(robot.container.querySelector('[data-application]')).not.toBeNull()
  })
})
