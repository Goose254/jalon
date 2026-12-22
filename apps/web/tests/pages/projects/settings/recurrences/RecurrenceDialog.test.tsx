import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  TYPE_ID,
  recurrence,
  renderRecurrencesTab,
} from '@tests/pages/projects/settings/recurrences/recurrenceFixtures'

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1200)
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-22T10:00:00.000Z') })
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const openAdd = async (): Promise<HTMLElement> => {
  await userEvent.click(await screen.findByRole('button', { name: 'Ajouter une récurrence' }))

  return screen.findByRole('dialog', { name: 'Ajouter une récurrence' })
}

const dates = (dialog: HTMLElement): (string | null)[] =>
  within(within(dialog).getByRole('list', { name: /Prochaines créations/ }))
    .getAllByRole('listitem')
    .map((item) => item.textContent)

describe('RecurrenceDialog', () => {
  it('montre les trois prochaines dates à mesure, puis envoie le formulaire', async () => {
    let sent: unknown = null
    renderRecurrencesTab(
      {
        'POST /api/projects/p1/recurrences': (_url: URL, body: unknown) => {
          sent = body

          return { status: 201, body: recurrence() }
        },
      },
      [],
    )
    const dialog = await openAdd()
    const field = (name: string): HTMLElement => within(dialog).getByLabelText(name)
    expect(field('Fuseau horaire')).toHaveValue('Europe/Paris')
    expect(field('À partir du')).toHaveValue('2026-12-22')
    expect(dates(dialog)).toEqual(['28/12/2026 09:00', '04/01/2027 09:00', '11/01/2027 09:00'])

    await userEvent.type(field('Nom'), 'Bilan')
    await userEvent.type(field('Titre'), 'Bilan de {{mois}')
    await userEvent.selectOptions(field('Fréquence'), 'Par mois')
    await userEvent.selectOptions(field('Jour du mois'), '31')
    expect(within(dialog).getByText(/Dans un mois plus court/)).toBeInTheDocument()
    await userEvent.clear(field('Tous les ... mois'))
    expect(within(dialog).getByText(/Complétez le calendrier/)).toBeInTheDocument()
    await userEvent.type(field('Tous les ... mois'), '2')
    await userEvent.selectOptions(field('Heure'), '18:00')
    expect(dates(dialog)).toEqual(['31/12/2026 18:00', '28/02/2027 18:00', '30/04/2027 18:00'])
    expect(dialog).toHaveTextContent('Tous les 2 mois, le 31 à 18 h (Europe/Paris)')
    expect(dialog).toHaveTextContent('Titre du prochain ticket : Bilan de décembre')

    await userEvent.click(within(dialog).getByRole('button', { name: 'Ajouter' }))
    await waitFor(() =>
      expect(sent).toEqual({
        name: 'Bilan',
        typeId: TYPE_ID,
        title: 'Bilan de {mois}',
        description: null,
        priority: 'medium',
        labels: [],
        assignee: { to: 'nobody' },
        dueDays: null,
        schedule: {
          frequency: { kind: 'monthly', every: 2, day: 31 },
          hour: 18,
          timeZone: 'Europe/Paris',
          startDate: '2026-12-22',
          end: { kind: 'never' },
        },
        waitForPrevious: false,
      }),
    )
  })

  it('retient l envoi tant qu un champ est à corriger', async () => {
    renderRecurrencesTab({}, [])
    const dialog = await openAdd()
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'lundi' }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Ajouter' }))

    expect(within(dialog).getByText('Donnez un nom à la récurrence.')).toBeInTheDocument()
    expect(within(dialog).getByText('Donnez un titre au ticket.')).toBeInTheDocument()
    expect(within(dialog).getByText('Choisissez au moins un jour.')).toBeInTheDocument()
  })

  it('recopie le contenu d un modèle dans le formulaire', async () => {
    renderRecurrencesTab(
      {
        'GET /api/projects/p1/issue-templates': () => ({
          body: {
            templates: [
              {
                id: 'm1',
                name: 'Anomalie',
                summary: '',
                typeId: '00000000-0000-4000-8000-0000000000b2',
                titlePrefix: '[Bug] ',
                description: {
                  type: 'doc',
                  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Étapes' }] }],
                },
                priority: 'highest',
                labels: ['qa'],
                isDefault: false,
                position: 0,
              },
            ],
          },
        }),
      },
      [],
    )
    const dialog = await openAdd()
    await userEvent.selectOptions(
      await within(dialog).findByLabelText("Partir d'un modèle"),
      'Anomalie',
    )
    expect(within(dialog).getByLabelText('Titre')).toHaveValue('[Bug] ')
    expect(within(dialog).getByLabelText('Type')).toHaveValue(
      '00000000-0000-4000-8000-0000000000b2',
    )
    expect(within(dialog).getByLabelText('Priorité')).toHaveValue('highest')
    expect(await within(dialog).findByText('Étapes')).toBeInTheDocument()
    expect(within(dialog).getByText('qa')).toBeInTheDocument()
  })

  it('n envoie que ce qui change, et dit un refus en clair', async () => {
    let sent: unknown = null
    renderRecurrencesTab({
      'PATCH /api/projects/p1/recurrences/r1': (_url: URL, body: unknown) => {
        sent = body

        return { status: 409, body: { reason: 'recurrence_invalid', problems: ['type_missing'] } }
      },
    })
    await userEvent.click(
      await screen.findByRole('button', { name: 'Modifier la récurrence Sauvegarde' }),
    )
    const dialog = await screen.findByRole('dialog', { name: 'Modifier la récurrence' })
    expect(within(dialog).getByText('Ada Lovelace')).toBeInTheDocument()
    await userEvent.clear(within(dialog).getByLabelText(/^Échéance, en jours/))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(sent).toEqual({ dueDays: null }))
    expect(await within(dialog).findByText(/La récurrence désigne un type/)).toBeInTheDocument()
  })
})
