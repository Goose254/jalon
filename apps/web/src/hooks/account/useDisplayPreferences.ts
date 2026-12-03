// -- Imports bibliothèques --
import type { Density, FontScale, ThemePreference } from '@jalon/shared'
import { useMantineColorScheme, type MantineColorScheme } from '@mantine/core'

// -- Imports internes --
import { useUpdateDisplayPreferences } from '@/hooks/account/useProfileMutations'
import { useSession } from '@/hooks/useSession'
import { useDisplayStore } from '@/store/useDisplayStore'
import type { DisplayState } from '@/types/shell/display.types'

/** Changements d'affichage qui valent à l'instant et, une personne connectée, se retiennent sur son compte. */
export type DisplayPreferenceActions = {
  setTheme: (theme: ThemePreference) => void
  setFontScale: (fontScale: FontScale) => void
  setDensity: (density: Density) => void
  setShortcutsEnabled: (enabled: boolean) => void
}

/**
 * Le thème, la taille du texte, la densité et les raccourcis : chaque choix s'applique tout de suite sur ce navigateur,
 * puis part sur le compte quand une session existe. Sans session, seul le choix local est gardé.
 */
export const useDisplayPreferences = (): DisplayPreferenceActions => {
  const { setColorScheme } = useMantineColorScheme()
  const signedIn: boolean = useSession().data !== undefined
  const update = useUpdateDisplayPreferences()
  const store: DisplayState = useDisplayStore.getState()
  const save = (change: Parameters<typeof update.mutate>[0]): void => {
    if (signedIn) {
      update.mutate(change)
    }
  }

  return {
    setTheme: (theme: ThemePreference): void => {
      setColorScheme(theme as MantineColorScheme)
      save({ theme })
    },
    setFontScale: (fontScale: FontScale): void => {
      store.setFontScale(fontScale)
      save({ fontScale })
    },
    setDensity: (density: Density): void => {
      store.setDensity(density)
      save({ density })
    },
    setShortcutsEnabled: (enabled: boolean): void => {
      store.setShortcutsEnabled(enabled)
      save({ shortcutsEnabled: enabled })
    },
  }
}
