// -- Imports bibliothèques --
import type { Density, DisplayPreferences, FontScale } from '@jalon/shared'
import { create, type StoreApi, type UseBoundStore } from 'zustand'

// -- Imports internes --
import {
  readShortcutsEnabled,
  writeShortcutsEnabled,
} from '@/components/ui/organisms/command/shortcutPreference'
import { applyDisplay, readLocalDisplay, writeLocalDisplay } from '@/theme/display'
import type { DisplayChoice } from '@/theme/display'
import type { DisplayState } from '@/types/shell/display.types'

/** Garde, applique et diffuse le choix d'affichage : il vaut aussitôt, puis se garde sur ce navigateur. */
const commit = (choice: DisplayChoice): void => {
  applyDisplay(choice)
  writeLocalDisplay(choice)
}

/**
 * Préférences d'affichage vues par l'interface : taille du texte, densité et raccourcis clavier. Les valeurs de départ
 * sont celles du navigateur ; celles du compte les remplacent à la connexion (`hydrate`). Un changement s'applique
 * à la racine aussitôt, sans attendre le serveur.
 */
export const useDisplayStore: UseBoundStore<StoreApi<DisplayState>> = create<DisplayState>()((
  set: StoreApi<DisplayState>['setState'],
): DisplayState => {
  const initial: DisplayChoice = readLocalDisplay()
  applyDisplay(initial)

  return {
    ...initial,
    shortcutsEnabled: readShortcutsEnabled(),
    setFontScale: (fontScale: FontScale): void =>
      set((state: DisplayState): DisplayState => {
        commit({ fontScale, density: state.density })

        return { ...state, fontScale }
      }),
    setDensity: (density: Density): void =>
      set((state: DisplayState): DisplayState => {
        commit({ fontScale: state.fontScale, density })

        return { ...state, density }
      }),
    setShortcutsEnabled: (enabled: boolean): void => {
      writeShortcutsEnabled(enabled)
      set({ shortcutsEnabled: enabled })
    },
    hydrate: (
      account: Pick<DisplayPreferences, 'fontScale' | 'density' | 'shortcutsEnabled'>,
    ): void =>
      set((state: DisplayState): DisplayState => {
        const choice: DisplayChoice = {
          fontScale: account.fontScale ?? state.fontScale,
          density: account.density ?? state.density,
        }
        if (account.shortcutsEnabled !== null) {
          writeShortcutsEnabled(account.shortcutsEnabled)
        }
        commit(choice)

        return {
          ...state,
          ...choice,
          shortcutsEnabled: account.shortcutsEnabled ?? state.shortcutsEnabled,
        }
      }),
  }
})
