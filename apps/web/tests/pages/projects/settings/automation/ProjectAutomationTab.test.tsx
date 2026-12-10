import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  renderAutomationTab,
  rule,
} from '@tests/pages/projects/settings/automation/automationFixtures'

beforeEach(() => {
  // Sans mise en page, jsdom donne au cadre du tableau une largeur de bureau : toutes les colonnes restent.
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1200)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('ProjectAutomationTab : la liste', () => {
  it('montre le nom, la phrase, l interrupteur et la dernière exécution', async () => {
    renderAutomationTab({}, [
      rule({
        lastRun: {
          id: 'x1',
          at: '2026-12-09T10:00:00.000Z',
          issueKey: 'ALP-4',
          outcome: 'failed',
          reason: 'no_transition',
        },
      }),
    ])

    const table = await screen.findByRole('table', { name: "Règles d'automatisation du projet" })
    const row = within(table).getByRole('row', { name: /Livrer/ })
    expect(row).toHaveTextContent(
      "Quand un ticket passe à « Terminé », assigner à personne et ajouter l'étiquette « livré ».",
    )
    expect(within(row).getByRole('switch', { name: 'Active' })).toBeChecked()
    expect(row).toHaveTextContent('Échouée')
    expect(row).toHaveTextContent('ALP-4')
    expect(row).not.toHaveTextContent('À corriger')
  })

  it('signale une règle à corriger et sa raison', async () => {
    renderAutomationTab({}, [rule({ problems: ['status_missing'] })])

    const row = await screen.findByRole('row', { name: /Livrer/ })
    expect(row).toHaveTextContent('À corriger')
    expect(row).toHaveTextContent("Un statut de la règle n'existe plus.")
  })

  it('désactive une règle par son interrupteur', async () => {
    let sent: unknown = null
    renderAutomationTab({
      'PUT /api/projects/p1/automation-rules/r1/enabled': (_url: URL, body: unknown) => {
        sent = body

        return { body: rule({ enabled: false }) }
      },
    })

    await userEvent.click(await screen.findByRole('switch', { name: 'Active' }))
    await waitFor(() => expect(sent).toEqual({ enabled: false }))
  })

  it('change l ordre par les boutons Monter et Descendre', async () => {
    let sent: unknown = null
    renderAutomationTab(
      {
        'PUT /api/projects/p1/automation-rules/order': (_url: URL, body: unknown) => {
          sent = body

          return { body: { rules: [] } }
        },
      },
      [rule(), rule({ id: 'r2', name: 'Relancer', position: 1 })],
    )

    await userEvent.click(await screen.findByRole('button', { name: 'Descendre Livrer' }))
    await waitFor(() => expect(sent).toEqual({ ids: ['r2', 'r1'] }))
  })

  it('montre le journal d une règle avec le motif d un échec', async () => {
    renderAutomationTab({
      'GET /api/projects/p1/automation-rules/r1/runs': () => ({
        body: {
          runs: [
            {
              id: 'x2',
              at: '2026-12-09T11:00:00.000Z',
              issueKey: 'ALP-5',
              outcome: 'ok',
              reason: null,
            },
            {
              id: 'x1',
              at: '2026-12-09T10:00:00.000Z',
              issueKey: 'ALP-4',
              outcome: 'failed',
              reason: 'member_unavailable',
            },
          ],
        },
      }),
    })

    await userEvent.click(await screen.findByRole('button', { name: 'Actions de la règle Livrer' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Voir les exécutions' }))
    const dialog = await screen.findByRole('dialog', { name: 'Exécutions de « Livrer »' })
    expect(await within(dialog).findByText('ALP-5')).toBeInTheDocument()
    expect(
      within(dialog).getByText('La personne ne peut plus être désignée dans ce projet.'),
    ).toBeInTheDocument()
  })

  it('supprime une règle après confirmation', async () => {
    let deleted: boolean = false
    renderAutomationTab({
      'DELETE /api/projects/p1/automation-rules/r1': () => {
        deleted = true

        return { status: 204 }
      },
    })

    await userEvent.click(await screen.findByRole('button', { name: 'Actions de la règle Livrer' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Supprimer' }))
    const dialog = await screen.findByRole('alertdialog', {
      name: 'Supprimer la règle « Livrer » ?',
    })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Supprimer' }))
    await waitFor(() => expect(deleted).toBe(true))
  })

  it("renvoie à l'entrée du projet sans le droit de gérer les règles", async () => {
    renderAutomationTab({}, [], ['project.read'])

    expect(await screen.findByText('Entrée du projet')).toBeInTheDocument()
  })
})
