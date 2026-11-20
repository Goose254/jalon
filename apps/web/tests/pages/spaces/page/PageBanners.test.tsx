import { MantineProvider } from '@mantine/core'
import { act, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { ConnectionBadge } from '@/pages/spaces/page/ConnectionBadge'
import { PageBanners } from '@/pages/spaces/page/PageBanners'
import { PresenceAvatars } from '@/pages/spaces/page/PresenceAvatars'
import type { PageAccess, PageBannersProps } from '@/pages/spaces/page/page.types'
import type { PageView } from '@/types/spaces/spaces.types'

const ACCESS: PageAccess = {
  archived: false,
  create: true,
  remove: true,
  restrict: true,
  edit: true,
  comment: true,
  moderate: false,
  restrictPage: true,
  removePage: true,
}

const PAGE = {
  id: 'p1',
  archivedAt: null,
  contentFlagged: false,
  permissions: ['page.read', 'page.delete'],
} as unknown as PageView

const banners = (over: Partial<PageBannersProps>): void => {
  render(
    <MantineProvider>
      <PageBanners
        page={PAGE}
        access={ACCESS}
        status="connected"
        readOnly={false}
        downgraded={false}
        restored={0}
        stop={null}
        onRetry={vi.fn()}
        onRestore={vi.fn()}
        restoring={false}
        {...over}
      />
    </MantineProvider>,
  )
}

describe('bandeaux de la page', () => {
  it("annonce une reprise de version signalée par le serveur, puis l'efface seul", () => {
    vi.useFakeTimers()
    banners({ restored: 1 })

    expect(screen.getByText('Cette page a été restaurée à une version antérieure')).toBeVisible()
    act(() => {
      vi.advanceTimersByTime(9_000)
    })
    expect(
      screen.queryByText('Cette page a été restaurée à une version antérieure'),
    ).not.toBeInTheDocument()
    vi.useRealTimers()
  })

  it("ne dit rien d'une page en bon état", () => {
    banners({})

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it.each([
    ['signin', 'Votre session a pris fin'],
    ['tooLarge', 'trop volumineuse'],
    ['unavailable', "n'aboutit pas"],
  ] as const)("explique l'arrêt %s", (stop, text) => {
    banners({ stop })

    expect(screen.getByText(new RegExp(text))).toBeInTheDocument()
  })

  it('prévient du contenu à vérifier seulement quand on peut modifier', () => {
    banners({ page: { ...PAGE, contentFlagged: true } as PageView })
    expect(screen.getByText(/ne forme pas un document valide/)).toBeInTheDocument()
  })

  it('propose de restaurer une page archivée à qui peut la supprimer', () => {
    banners({ page: { ...PAGE, archivedAt: '2026-10-01T09:00:00.000Z' } as PageView })

    expect(screen.getByText(/Cette page est archivée/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Restaurer la page' })).toBeInTheDocument()
  })

  it('annonce la perte du droit de modifier', () => {
    banners({ readOnly: true, downgraded: true })

    expect(screen.getByText(/Votre droit de modifier cette page a été retiré/)).toBeInTheDocument()
  })
})

describe('état de la connexion', () => {
  it('le dit en toutes lettres, avec le badge de lecture seule', () => {
    render(
      <MantineProvider>
        <ConnectionBadge
          status="reconnecting"
          readOnly
        />
      </MantineProvider>,
    )

    expect(screen.getByText('Reconnexion')).toBeInTheDocument()
    expect(screen.getByText('Lecture seule')).toBeInTheDocument()
  })
})

describe('présence', () => {
  it("n'affiche rien sans autre participant, sinon un nom par personne", () => {
    const { rerender } = render(
      <MantineProvider>
        <PresenceAvatars users={[]} />
      </MantineProvider>,
    )
    expect(screen.queryByRole('list')).not.toBeInTheDocument()

    rerender(
      <MantineProvider>
        <PresenceAvatars users={[{ userId: 'u', name: 'Sam Durand', color: '#aa3344' }]} />
      </MantineProvider>,
    )
    expect(screen.getByRole('listitem', { name: 'Sam Durand' })).toHaveAttribute(
      'title',
      'Sam Durand',
    )
  })
})
