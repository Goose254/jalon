import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  renderAutomationTab,
  rule,
} from '@tests/pages/projects/settings/automation/automationFixtures'

afterEach(() => {
  vi.unstubAllGlobals()
})

const openEditor = async (): Promise<HTMLElement> => {
  await userEvent.click(await screen.findByRole('button', { name: 'Ajouter une règle' }))

  return screen.findByRole('dialog', { name: 'Ajouter une règle' })
}

describe("ProjectAutomationTab : l'éditeur", () => {
  it('ouvre un exemple pré-rempli depuis l état vide et l envoie tel quel', async () => {
    let sent: unknown = null
    renderAutomationTab(
      {
        'POST /api/projects/p1/automation-rules': (_url: URL, body: unknown) => {
          sent = body

          return { status: 201, body: rule() }
        },
      },
      [],
    )

    await userEvent.click(
      await screen.findByRole('button', {
        name: 'Fermer le parent quand toutes les sous-tâches sont terminées',
      }),
    )
    const dialog = await screen.findByRole('dialog', { name: 'Ajouter une règle' })
    expect(dialog).toHaveTextContent(
      "Quand toutes les sous-tâches d'un ticket sont terminées, passer à « Terminé ».",
    )
    await userEvent.click(within(dialog).getByRole('button', { name: 'Ajouter' }))

    await waitFor(() =>
      expect(sent).toEqual({
        name: 'Fermer le parent quand toutes les sous-tâches sont terminées',
        trigger: { type: 'subtasks.done' },
        conditions: {},
        actions: [{ type: 'transition', statusId: '00000000-0000-4000-8000-0000000000a3' }],
      }),
    )
  })

  it('ajoute, monte et retire des actions, et la phrase suit', async () => {
    let sent: unknown = null
    renderAutomationTab({
      'POST /api/projects/p1/automation-rules': (_url: URL, body: unknown) => {
        sent = body

        return { status: 201, body: rule() }
      },
    })
    const dialog = await openEditor()

    await userEvent.type(within(dialog).getByLabelText('Nom'), 'Trier')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Ajouter une action' }))
    const second = within(dialog).getByRole('group', { name: 'Action 2' })
    await userEvent.selectOptions(within(second).getByLabelText('Faire'), 'Ajouter une étiquette')
    await userEvent.type(within(second).getByLabelText('Étiquette'), 'tri')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Ajouter une action' }))
    const third = within(dialog).getByRole('group', { name: 'Action 3' })
    await userEvent.selectOptions(within(third).getByLabelText('Faire'), 'Changer la priorité')
    expect(within(dialog).queryByRole('button', { name: 'Ajouter une action' })).toBeNull()

    await userEvent.click(within(dialog).getByRole('button', { name: "Monter l'action 2" }))
    await userEvent.click(within(dialog).getByRole('button', { name: "Retirer l'action 3" }))
    expect(dialog).toHaveTextContent(
      "Quand un ticket est créé, ajouter l'étiquette « tri » et assigner au responsable du projet.",
    )
    await userEvent.click(within(dialog).getByRole('button', { name: 'Ajouter' }))

    await waitFor(() =>
      expect(sent).toEqual({
        name: 'Trier',
        trigger: { type: 'issue.created' },
        conditions: {},
        actions: [
          { type: 'label.add', label: 'tri' },
          { type: 'assign', to: 'lead', userId: null },
        ],
      }),
    )
  })

  it('signale les champs manquants à côté de chacun, sans rien envoyer', async () => {
    const fetchMock = renderAutomationTab()
    const dialog = await openEditor()

    await userEvent.selectOptions(
      within(dialog).getByLabelText('Quand'),
      "Un ticket n'a pas changé depuis un certain temps",
    )
    await userEvent.clear(within(dialog).getByLabelText('Sans changement depuis (jours)'))
    await userEvent.type(within(dialog).getByLabelText('Sans changement depuis (jours)'), '400')
    const action = within(dialog).getByRole('group', { name: 'Action 1' })
    await userEvent.selectOptions(within(action).getByLabelText('Qui'), 'Une personne choisie')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Ajouter' }))

    expect(await within(dialog).findByText('Saisissez le nom de la règle.')).toBeInTheDocument()
    expect(
      within(dialog).getByText('Saisissez un nombre de jours entre 1 et 365.'),
    ).toBeInTheDocument()
    expect(within(action).getByText('Choisissez une personne.')).toBeInTheDocument()
    expect(
      (fetchMock.mock.calls as [string, RequestInit | undefined][]).some(
        ([, init]: [string, RequestInit | undefined]): boolean => init?.method === 'POST',
      ),
    ).toBe(false)
  })

  it('modifie une règle en n envoyant que ce qui change, et duplique sous un nouveau nom', async () => {
    let sent: unknown = null
    renderAutomationTab({
      'PATCH /api/projects/p1/automation-rules/r1': (_url: URL, body: unknown) => {
        sent = body

        return { body: rule() }
      },
    })

    await userEvent.click(await screen.findByRole('button', { name: 'Modifier la règle Livrer' }))
    const dialog = await screen.findByRole('dialog', { name: 'Modifier la règle' })
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Bug' }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() =>
      expect(sent).toEqual({ conditions: { typeIds: ['00000000-0000-4000-8000-0000000000b1'] } }),
    )

    await userEvent.click(await screen.findByRole('button', { name: 'Actions de la règle Livrer' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Dupliquer' }))
    const copy = await screen.findByRole('dialog', { name: 'Dupliquer la règle' })
    expect(within(copy).getByLabelText('Nom')).toHaveValue('Livrer (copie)')
  })

  it('montre un refus du serveur sur une référence indisponible', async () => {
    renderAutomationTab({
      'POST /api/projects/p1/automation-rules': () => ({
        status: 409,
        body: { statusCode: 409, message: 'Conflict', reason: 'automation_invalid' },
      }),
    })
    const dialog = await openEditor()
    await userEvent.type(within(dialog).getByLabelText('Nom'), 'Règle')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Ajouter' }))

    expect(
      await within(dialog).findByText(/qui n'est pas disponible dans ce projet/),
    ).toBeInTheDocument()
  })
})
