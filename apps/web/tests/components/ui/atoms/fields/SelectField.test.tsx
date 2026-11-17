import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const OPTIONS = [
  { value: 'a', label: 'Premier' },
  { value: 'b', label: 'Second' },
]

describe('SelectField', () => {
  it("associe l'étiquette à la liste et propose les choix", async () => {
    renderWithProviders(
      <SelectField
        label="Rôle"
        options={OPTIONS}
      />,
    )

    const select = screen.getByLabelText('Rôle')
    await userEvent.selectOptions(select, 'b')

    expect(select).toHaveValue('b')
    expect(screen.getByRole('option', { name: 'Premier' })).toBeInTheDocument()
  })

  it("affiche l'aide sous la liste", () => {
    renderWithProviders(
      <SelectField
        label="Rôle"
        hint="Un seul rôle à la fois."
        options={OPTIONS}
      />,
    )

    expect(screen.getByText('Un seul rôle à la fois.')).toBeInTheDocument()
  })
})
