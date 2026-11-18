import { MantineProvider } from '@mantine/core'
import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { GroupGrantsSection } from '@/pages/admin/groups/GroupGrantsSection'
import type { GroupGrant } from '@/types/admin/authz.types'

const ROLE = { id: 'r', slug: 'space-member', name: 'x', isSystem: true } as const

const grants = (over: Partial<GroupGrant>[]): GroupGrant[] =>
  over.map((grant: Partial<GroupGrant>, index: number): GroupGrant => ({
    id: `g${index}`,
    role: ROLE,
    scope: 'space',
    project: null,
    space: null,
    grantedAt: '2026-04-01T09:00:00.000Z',
    ...grant,
  }))

const renderGrants = (list: GroupGrant[]): void => {
  render(
    <MantineProvider>
      <GroupGrantsSection grants={list} />
    </MantineProvider>,
  )
}

describe("accords d'un groupe sur un espace", () => {
  it("montre l'espace, sa clé et son nom, au lieu d'un projet masqué", () => {
    renderGrants(grants([{ space: { id: 's1', key: 'WIKI', name: 'Guide interne' } }]))

    const row = screen.getAllByRole('row')[1]!
    expect(within(row).getByText('WIKI')).toBeInTheDocument()
    expect(within(row).getByText('Guide interne')).toBeInTheDocument()
    expect(within(row).queryByText('Projet non visible')).not.toBeInTheDocument()
  })

  it("dit « espace non visible » quand l'API ne nomme pas l'espace", () => {
    renderGrants(grants([{ space: null }]))

    expect(screen.getByText('Espace non visible')).toBeInTheDocument()
    expect(screen.queryByText('Projet non visible')).not.toBeInTheDocument()
  })

  it('garde le texte du projet masqué pour un accord de projet', () => {
    renderGrants(grants([{ scope: 'project', project: null }]))

    expect(screen.getByText('Projet non visible')).toBeInTheDocument()
  })
})
