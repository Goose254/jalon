import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { useTreeKeys } from '@/pages/spaces/tree/useTreeKeys'

const Tree = ({ toggle }: { toggle: (id: string) => void }): React.ReactElement => {
  const onKeyDown = useTreeKeys(
    toggle,
    (link: HTMLElement): boolean | undefined => {
      const value = link.closest('[role="treeitem"]')?.getAttribute('aria-expanded')

      return value === null || value === undefined ? undefined : value === 'true'
    },
    (link: HTMLElement): string | null => link.getAttribute('data-id'),
  )

  return (
    <div
      role="tree"
      tabIndex={-1}
      onKeyDown={onKeyDown}
    >
      <ul>
        <li
          role="treeitem"
          aria-selected="false"
          aria-expanded="true"
        >
          <a
            href="#a"
            data-tree-link=""
            data-id="a"
          >
            Accueil
          </a>
          <ul role="group">
            <li
              role="treeitem"
              aria-selected="false"
            >
              <a
                href="#b"
                data-tree-link=""
                data-id="b"
              >
                Démarrage
              </a>
            </li>
          </ul>
        </li>
        <li
          role="treeitem"
          aria-selected="false"
          aria-expanded="false"
        >
          <a
            href="#c"
            data-tree-link=""
            data-id="c"
          >
            Glossaire
          </a>
        </li>
        <li
          role="treeitem"
          aria-selected="false"
        >
          <a
            href="#d"
            data-tree-link=""
            data-id="d"
          >
            Procédures
          </a>
        </li>
      </ul>
    </div>
  )
}

const press = (name: string, key: string): void => {
  const link = screen.getByRole('link', { name })
  link.focus()
  fireEvent.keyDown(link, { key })
}

describe('useTreeKeys', () => {
  it('descend et monte entre les liens visibles, et va aux extrémités', () => {
    render(<Tree toggle={vi.fn()} />)

    press('Accueil', 'ArrowDown')
    expect(screen.getByRole('link', { name: 'Démarrage' })).toHaveFocus()
    press('Démarrage', 'ArrowUp')
    expect(screen.getByRole('link', { name: 'Accueil' })).toHaveFocus()
    press('Accueil', 'End')
    expect(screen.getByRole('link', { name: 'Procédures' })).toHaveFocus()
    press('Procédures', 'Home')
    expect(screen.getByRole('link', { name: 'Accueil' })).toHaveFocus()
  })

  it('replie un nœud ouvert, déplie un nœud fermé, et remonte au parent sur une feuille', () => {
    const toggle = vi.fn()
    render(<Tree toggle={toggle} />)

    press('Accueil', 'ArrowLeft')
    press('Glossaire', 'ArrowRight')
    expect(toggle.mock.calls).toEqual([['a'], ['c']])

    press('Démarrage', 'ArrowLeft')
    expect(screen.getByRole('link', { name: 'Accueil' })).toHaveFocus()
    press('Accueil', 'ArrowRight')
    expect(screen.getByRole('link', { name: 'Démarrage' })).toHaveFocus()
  })

  it('va au prochain titre qui commence par les lettres tapées, sans tenir compte de la casse', () => {
    render(<Tree toggle={vi.fn()} />)

    press('Accueil', 'P')
    expect(screen.getByRole('link', { name: 'Procédures' })).toHaveFocus()
  })

  it('accumule les lettres tapées à la suite pour affiner la recherche', () => {
    render(<Tree toggle={vi.fn()} />)

    press('Accueil', 'g')
    press('Glossaire', 'l')

    expect(screen.getByRole('link', { name: 'Glossaire' })).toHaveFocus()
  })
})
