import { RECURRENCES_MAX } from '@jalon/shared'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  recurrence,
  renderRecurrencesTab,
} from '@tests/pages/projects/settings/recurrences/recurrenceFixtures'

beforeEach(() => {
  // Sans mise en page, jsdom donne au cadre du tableau une largeur de bureau : toutes les colonnes restent.
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1200)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const row = async (): Promise<HTMLElement> => {
  const table = await screen.findByRole('table', { name: 'Tickets récurrents du projet' })

  return within(table).getByRole('row', { name: /Sauvegarde/ })
}

const openMenu = async (item: string): Promise<void> => {
  await userEvent.click(
    await screen.findByRole('button', { name: 'Autres actions pour Sauvegarde' }),
  )
  await userEvent.click(await screen.findByRole('menuitem', { name: item }))
}

describe('ProjectRecurrencesTab', () => {
  it('montre la phrase, la prochaine création dans le fuseau de la personne et la dernière occurrence', async () => {
    renderRecurrencesTab({}, [
      recurrence({
        lastRun: {
          id: 'x1',
          at: '2026-12-21T08:00:10.000Z',
          occurrence: '2026-12-21T08:00:00.000Z',
          outcome: 'skipped',
          reason: 'previous_open',
          issue: null,
        },
      }),
    ])

    const line = await row()
    expect(line).toHaveTextContent('Tous les lundis à 9 h (Europe/Paris)')
    expect(line).toHaveTextContent('28/12/2026 09:00')
    expect(line).toHaveTextContent('Sauté')
    expect(line).toHaveTextContent("Le ticket précédent n'est pas terminé")
    expect(within(line).getByRole('switch', { name: 'Active' })).toBeChecked()
    expect(line).not.toHaveTextContent('À corriger')
  })

  it('signale une récurrence à corriger, en pause, éteinte ou terminée', async () => {
    renderRecurrencesTab({}, [
      recurrence({
        enabled: false,
        nextRunAt: null,
        pausedAt: '2026-12-20T08:00:00.000Z',
        problems: ['member_unavailable'],
      }),
      recurrence({ id: 'r2', name: 'Bilan', nextRunAt: null }),
    ])

    const line = await row()
    expect(line).toHaveTextContent('À corriger')
    expect(line).toHaveTextContent("La personne choisie n'est plus disponible dans ce projet.")
    expect(line).toHaveTextContent('En pause')
    expect(line).toHaveTextContent('après 5 échecs de suite')
    expect(line).toHaveTextContent('Éteinte')
    expect(screen.getByRole('row', { name: /Bilan/ })).toHaveTextContent('Terminée')
  })

  it('dit quoi faire quand il n y en a aucune', async () => {
    renderRecurrencesTab({}, [])
    expect(await screen.findByText('Aucun ticket récurrent')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ajouter une récurrence' })).toBeInTheDocument()
  })

  it('cache l ajout au maximum', async () => {
    renderRecurrencesTab(
      {},
      Array.from({ length: RECURRENCES_MAX }, (_, index) =>
        recurrence({ id: `r${String(index)}`, name: `R${String(index)}` }),
      ),
    )
    expect(await screen.findByText(/Le projet a 30 récurrences, le maximum/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ajouter une récurrence' })).toBeNull()
  })

  it('éteint une récurrence par son interrupteur', async () => {
    let sent: unknown = null
    renderRecurrencesTab({
      'PUT /api/projects/p1/recurrences/r1/enabled': (_url: URL, body: unknown) => {
        sent = body

        return { body: recurrence({ enabled: false, nextRunAt: null }) }
      },
    })
    await userEvent.click(within(await row()).getByRole('switch', { name: 'Active' }))
    await waitFor(() => expect(sent).toEqual({ enabled: false }))
  })

  it('crée un ticket à la demande et y mène, ou dit que la limite est atteinte', async () => {
    let calls = 0
    renderRecurrencesTab({
      'POST /api/projects/p1/recurrences/r1/run': () => {
        calls += 1

        return calls === 1
          ? { status: 201, body: { issue: { key: 'ALP-12', number: 12 } } }
          : { status: 429, body: { message: 'Trop de tentatives.' } }
      },
    })
    await openMenu('Créer maintenant')
    expect(await screen.findByRole('link', { name: 'ALP-12' })).toHaveAttribute(
      'href',
      '/projets/p1/tickets/12',
    )
    await openMenu('Créer maintenant')
    expect(await screen.findByText(/Trop de créations à la demande/)).toBeInTheDocument()
  })

  it('montre le journal avec ses tickets et ses motifs', async () => {
    const at = '2026-12-21T08:00:10.000Z'
    renderRecurrencesTab({
      'GET /api/projects/p1/recurrences/r1/runs': () => ({
        body: {
          runs: [
            {
              id: 'x1',
              at,
              occurrence: null,
              outcome: 'created',
              reason: null,
              issue: { key: 'ALP-9', number: 9 },
            },
            {
              id: 'x2',
              at,
              occurrence: '2026-12-14T08:00:00.000Z',
              outcome: 'missed',
              reason: null,
              issue: null,
            },
            {
              id: 'x3',
              at,
              occurrence: '2026-12-07T08:00:00.000Z',
              outcome: 'failed',
              reason: 'type_missing',
              issue: null,
            },
          ],
        },
      }),
    })
    await openMenu('Journal')
    const dialog = await screen.findByRole('dialog', { name: 'Journal de Sauvegarde' })
    expect(await within(dialog).findByRole('link', { name: 'ALP-9' })).toBeInTheDocument()
    expect(within(dialog).getByRole('row', { name: /ALP-9/ })).toHaveTextContent('À la demande')
    expect(within(dialog).getByRole('row', { name: /14\/12\/2026/ })).toHaveTextContent('Manqué')
    expect(within(dialog).getByRole('row', { name: /07\/12\/2026/ })).toHaveTextContent(
      'Type de ticket disparu',
    )
  })

  it('supprime après confirmation', async () => {
    let removed = false
    renderRecurrencesTab({
      'DELETE /api/projects/p1/recurrences/r1': () => {
        removed = true

        return { status: 204 }
      },
    })
    await openMenu('Supprimer')
    const dialog = await screen.findByRole('alertdialog', { name: 'Supprimer Sauvegarde ?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Supprimer' }))
    await waitFor(() => expect(removed).toBe(true))
  })

  it('renvoie à l entrée du projet sans le droit de les gérer', async () => {
    renderRecurrencesTab({}, [recurrence()], ['project.read'])
    expect(await screen.findByText('Entrée du projet')).toBeInTheDocument()
  })
})
