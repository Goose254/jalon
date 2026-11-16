import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { RuleList } from '@/components/ui/molecules/security/RuleList'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('RuleList', () => {
  it('marque les règles remplies', () => {
    renderWithProviders(
      <RuleList
        items={[
          { label: '12 caractères minimum', met: true },
          { label: 'Une majuscule', met: false },
        ]}
      />,
    )

    expect(screen.getByText('12 caractères minimum')).toHaveAttribute('data-met', 'true')
    expect(screen.getByText('Une majuscule')).toHaveAttribute('data-met', 'false')
  })
})
