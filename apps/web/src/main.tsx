// -- Imports bibliothèques --
import '@mantine/core/styles.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

// -- Imports internes --
import '@/theme/fonts.css'
import '@/theme/global.css'
import '@/theme/motion.css'
import { App } from '@/App'
import { i18nReady } from '@/i18n'

const container: HTMLElement | null = document.getElementById('root')

if (!container) {
  throw new Error('Élément #root introuvable.')
}

// Une langue gardée autre que le français charge ses textes avant le premier affichage : l'amorce reste visible jusque-là.
void i18nReady.then((): void => {
  createRoot(container).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
