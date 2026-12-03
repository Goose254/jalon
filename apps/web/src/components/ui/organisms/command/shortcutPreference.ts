// -- Imports internes --
import { SHORTCUTS_STORAGE_KEY } from '@/components/ui/organisms/command/shortcuts.constants'

/**
 * Les raccourcis d'une touche sont actifs sauf si la personne les a coupés sur ce navigateur. Un stockage indisponible
 * laisse les raccourcis actifs.
 */
export const readShortcutsEnabled = (): boolean => {
  try {
    return window.localStorage.getItem(SHORTCUTS_STORAGE_KEY) !== 'off'
  } catch {
    return true
  }
}

/** Retient le choix de la personne ; un stockage refusé est sans conséquence. */
export const writeShortcutsEnabled = (enabled: boolean): void => {
  try {
    window.localStorage.setItem(SHORTCUTS_STORAGE_KEY, enabled ? 'on' : 'off')
  } catch {
    // Choix gardé pour la session seulement.
  }
}
