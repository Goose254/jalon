import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { TemplatePicker } from '@/pages/projects/tickets/create/TemplatePicker'
import type { IssueTemplate } from '@/types/templates/templates.types'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const template = (id: string, name: string, summary: string = ''): IssueTemplate => ({
  id,
  name,
  summary,
  typeId: 'ty1',
  titlePrefix: '',
  description: null,
  priority: null,
  labels: [],
  isDefault: false,
  position: 0,
})

const TEMPLATES: IssueTemplate[] = [
  template('a', 'Anomalie', 'Pour signaler un défaut'),
  template('b', 'Incident'),
]

describe('TemplatePicker', () => {
  it("n'apparaît pas quand le type n'a aucun modèle", () => {
    renderWithProviders(
      <TemplatePicker
        templates={[]}
        templateId={null}
        onSelect={vi.fn()}
      />,
    )

    expect(screen.queryByLabelText('Modèle')).not.toBeInTheDocument()
  })

  it('propose « Aucun modèle » puis les modèles, et montre la phrase du modèle choisi', () => {
    renderWithProviders(
      <TemplatePicker
        templates={TEMPLATES}
        templateId="a"
        onSelect={vi.fn()}
      />,
    )

    const select: HTMLSelectElement = screen.getByLabelText('Modèle')
    expect([...select.options].map((option: HTMLOptionElement): string => option.text)).toEqual([
      'Aucun modèle',
      'Anomalie',
      'Incident',
    ])
    expect(select.value).toBe('a')
    expect(screen.getByText('Pour signaler un défaut')).toBeInTheDocument()
  })

  it('rend le modèle choisi, ou nul pour « Aucun modèle »', async () => {
    const onSelect = vi.fn()
    renderWithProviders(
      <TemplatePicker
        templates={TEMPLATES}
        templateId="a"
        onSelect={onSelect}
      />,
    )

    await userEvent.selectOptions(screen.getByLabelText('Modèle'), 'Incident')
    await userEvent.selectOptions(screen.getByLabelText('Modèle'), 'Aucun modèle')

    expect(onSelect.mock.calls).toEqual([['b'], [null]])
  })
})
