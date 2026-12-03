// -- Imports bibliothèques --
import type { Density, DisplayPreferences, FontScale } from '@jalon/shared'

/** État des préférences d'affichage qui touchent toute l'interface */
export type DisplayState = {
  /** Taille du texte choisie */
  fontScale: FontScale
  /** Densité des espacements choisie */
  density: Density
  /** Détermine si les raccourcis d'une touche sont actifs */
  shortcutsEnabled: boolean
  setFontScale: (fontScale: FontScale) => void
  setDensity: (density: Density) => void
  setShortcutsEnabled: (enabled: boolean) => void
  /** Reprend les valeurs du compte ; une valeur nulle laisse le choix local */
  hydrate: (account: Pick<DisplayPreferences, 'fontScale' | 'density' | 'shortcutsEnabled'>) => void
}
