import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router'
import { MantineProvider } from '@mantine/core'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, type RenderResult } from '@testing-library/react'

import { createColorSchemeManager } from '@/theme/colorScheme'
import { cssVariablesResolver, theme } from '@/theme/theme'

/** Rend un élément dans le thème Mantine (transitions coupées par env="test"), un cache de requêtes neuf et un routeur en mémoire placé sur `route`. */
export const renderWithProviders = (element: ReactElement, route: string = '/'): RenderResult =>
  render(
    <MantineProvider
      theme={theme}
      cssVariablesResolver={cssVariablesResolver}
      defaultColorScheme="light"
      env="test"
      colorSchemeManager={createColorSchemeManager()}
    >
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <MemoryRouter initialEntries={[route]}>{element}</MemoryRouter>
      </QueryClientProvider>
    </MantineProvider>,
  )
