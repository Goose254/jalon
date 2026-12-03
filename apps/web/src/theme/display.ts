// -- Imports bibliothèques --
import { DENSITIES, FONT_SCALES, type Density, type FontScale } from '@jalon/shared'

// -- Imports internes --
import { SPACE_SCALE_VARIABLE, TEXT_SCALE_VARIABLE } from '@/theme/themeTokens'

/** Multiplicateur de chaque taille de texte, appliqué à l'échelle typographique et aux dimensions des composants. */
export const FONT_SCALE_FACTORS: Record<FontScale, number> = {
  small: 0.9,
  normal: 1,
  large: 1.1,
  xlarge: 1.25,
}

/** Multiplicateur de chaque densité, appliqué à l'échelle d'espacement. */
export const DENSITY_FACTORS: Record<Density, number> = {
  compact: 0.8,
  normal: 1,
  airy: 1.25,
}

/** Clé du stockage local du choix d'affichage : les multiplicateurs sont gardés tels quels pour le script d'amorce. */
export const DISPLAY_STORAGE_KEY: string = 'jalon-display'

/** Choix d'affichage de la personne : la taille du texte et la densité. */
export type DisplayChoice = { fontScale: FontScale; density: Density }

/** Choix d'origine : ni agrandi ni resserré. */
export const DEFAULT_DISPLAY: DisplayChoice = { fontScale: 'normal', density: 'normal' }

/** Pose les deux multiplicateurs sur l'élément racine : tous les jetons de texte et d'espacement les suivent. */
export const applyDisplay = (
  choice: DisplayChoice,
  root: HTMLElement = document.documentElement,
): void => {
  root.style.setProperty(TEXT_SCALE_VARIABLE, String(FONT_SCALE_FACTORS[choice.fontScale]))
  root.style.setProperty(SPACE_SCALE_VARIABLE, String(DENSITY_FACTORS[choice.density]))
}

/** Lit le choix gardé sur ce navigateur ; une valeur absente ou illisible redonne les valeurs d'origine. */
export const readLocalDisplay = (): DisplayChoice => {
  try {
    const raw: string | null = window.localStorage.getItem(DISPLAY_STORAGE_KEY)
    const parsed: { fontScale?: unknown; density?: unknown } =
      raw === null ? {} : (JSON.parse(raw) as { fontScale?: unknown; density?: unknown })

    return {
      fontScale:
        FONT_SCALES.find((value: FontScale): boolean => value === parsed.fontScale) ?? 'normal',
      density: DENSITIES.find((value: Density): boolean => value === parsed.density) ?? 'normal',
    }
  } catch {
    return DEFAULT_DISPLAY
  }
}

/**
 * Garde le choix sur ce navigateur, avec les multiplicateurs que `display-init.js` pose avant le premier affichage :
 * sans cela la page s'afficherait à la taille d'origine un instant.
 */
export const writeLocalDisplay = (choice: DisplayChoice): void => {
  try {
    window.localStorage.setItem(
      DISPLAY_STORAGE_KEY,
      JSON.stringify({
        ...choice,
        text: FONT_SCALE_FACTORS[choice.fontScale],
        space: DENSITY_FACTORS[choice.density],
      }),
    )
  } catch {
    // Le choix vaut alors pour cette visite seulement.
  }
}
