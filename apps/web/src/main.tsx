// -- Imports bibliothèques --
import '@mantine/core/styles.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

// -- Imports internes --
import '@/theme/fonts.css'
import '@/theme/global.css'
import '@/theme/motion.css'
import '@/i18n'
import { App } from '@/App'

const container: HTMLElement | null = document.getElementById('root')

if (!container) {
  throw new Error('Élément #root introuvable.')
}

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
