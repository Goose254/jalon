import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { MemberCell } from '@/pages/projects/members/MemberCell'
import type { ProjectMember } from '@/types/projects/projects.types'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const MEMBER: ProjectMember = {
  id: 'b1',
  principalType: 'user',
  principalId: 'u1',
  name: 'Ada Admin',
  email: 'ada.admin@example.com',
  active: true,
  memberCount: null,
  role: { id: 'r', slug: 'project-member', name: 'Membre', isSystem: true },
  selfGranted: false,
  grantedAt: '2026-11-01T00:00:00.000Z',
}

describe('MemberCell', () => {
  it("montre le nom et l'adresse d'une personne", () => {
    renderWithProviders(<MemberCell member={MEMBER} />)

    expect(screen.getByText('Ada Admin')).toBeInTheDocument()
    expect(screen.getByText('ada.admin@example.com')).toBeInTheDocument()
    expect(screen.queryByText('Application')).not.toBeInTheDocument()
  })

  it('montre un compte de service avec la mention « Application », une icône et sans adresse', () => {
    const { container } = renderWithProviders(
      <MemberCell
        member={{
          ...MEMBER,
          principalType: 'service_account',
          name: 'Robot de livraison',
          email: null,
        }}
      />,
    )

    expect(screen.getByText('Application')).toBeInTheDocument()
    expect(container.querySelector('[data-application]')).not.toBeNull()
    expect(screen.queryByText(/@/)).not.toBeInTheDocument()
    expect(screen.queryByText('RD')).not.toBeInTheDocument()
  })
})
