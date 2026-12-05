import { type Page } from '@playwright/test'

/** Une combinaison d'affichage à essayer : le thème du système et, au besoin, les préférences de taille et de densité. */
export type LayoutVariant = {
  name: string
  colorScheme: 'light' | 'dark'
  display?: { fontScale: string; density: string; text: number; space: number }
}

/** Clair par défaut, sombre, texte grand et densité resserrée, texte grand et densité aérée. */
export const LAYOUT_VARIANTS: readonly LayoutVariant[] = [
  { name: 'clair', colorScheme: 'light' },
  { name: 'sombre', colorScheme: 'dark' },
  {
    name: 'grand-compact',
    colorScheme: 'light',
    display: { fontScale: 'large', density: 'compact', text: 1.1, space: 0.8 },
  },
  {
    name: 'grand-aere',
    colorScheme: 'dark',
    display: { fontScale: 'large', density: 'airy', text: 1.1, space: 1.25 },
  },
]

/** Pose les préférences d'affichage de la variante avant tout script, comme après une visite précédente. */
export const seedVariant = async (page: Page, variant: LayoutVariant): Promise<void> => {
  if (variant.display !== undefined) {
    await page.addInitScript((display: LayoutVariant['display']) => {
      window.localStorage.setItem('jalon-display', JSON.stringify(display))
    }, variant.display)
  }
}

/** Débordement horizontal de la page et de la zone principale, en pixels : zéro quand rien ne dépasse. */
export const overflow = (page: Page): Promise<number> =>
  page.evaluate(() => {
    const main = document.getElementById('contenu')

    return Math.max(
      document.documentElement.scrollWidth - window.innerWidth,
      main === null ? 0 : main.scrollWidth - main.clientWidth,
    )
  })
