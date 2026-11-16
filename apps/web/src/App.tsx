// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { BrowserRouter } from 'react-router'
import { MantineProvider, type MantineColorSchemeManager } from '@mantine/core'
import { QueryClientProvider } from '@tanstack/react-query'

// -- Imports internes --
import { AppRoutes } from '@/router/AppRoutes'
import { queryClient } from '@/services/api/queryClient'
import { createColorSchemeManager } from '@/theme/colorScheme'
import { cssVariablesResolver, theme } from '@/theme/theme'

const colorSchemeManager: MantineColorSchemeManager = createColorSchemeManager()

export const App = (): ReactElement => {
  return (
    <MantineProvider
      theme={theme}
      cssVariablesResolver={cssVariablesResolver}
      defaultColorScheme="auto"
      colorSchemeManager={colorSchemeManager}
    >
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </QueryClientProvider>
    </MantineProvider>
  )
}
