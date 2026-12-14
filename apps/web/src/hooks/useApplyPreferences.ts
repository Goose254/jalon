// -- Imports bibliothèques --
import { useEffect } from 'react'
import { useMantineColorScheme } from '@mantine/core'

// -- Imports internes --
import { useApplyLanguage } from '@/hooks/useApplyLanguage'
import { useInstance } from '@/hooks/useInstance'
import { useDisplayStore } from '@/store/useDisplayStore'
import type { AuthUser } from '@/types/auth/auth.types'
import { setDefaultTimeZone, setPreferredDateFormat } from '@/utils/date.utils'

/**
 * Applique les préférences d'affichage de la personne connectée : langue, fuseau et format des dates, posés pendant le rendu
 * pour que les écrans qui suivent les écrivent déjà ainsi, et thème, taille du texte, densité et raccourcis, appliqués
 * dès que le compte en a. Sans choix, le fuseau de l'instance et les choix locaux du navigateur restent.
 */
export const useApplyPreferences = (user: AuthUser | undefined): void => {
  const instance = useInstance().data
  const { setColorScheme } = useMantineColorScheme()
  const preferences = user?.preferences ?? null
  const theme = preferences?.theme ?? null
  const fontScale = preferences?.fontScale ?? null
  const density = preferences?.density ?? null
  const shortcutsEnabled = preferences?.shortcutsEnabled ?? null
  const instanceZone: string | undefined =
    instance?.configured === true ? instance.timezone : undefined

  useApplyLanguage(preferences?.language ?? null)
  setDefaultTimeZone(preferences?.timeZone ?? instanceZone)
  setPreferredDateFormat(preferences?.dateFormat ?? undefined)

  useEffect((): void => {
    if (theme !== null) {
      setColorScheme(theme)
    }
  }, [theme, setColorScheme])

  // La taille du texte, la densité et les raccourcis du compte l'emportent sur le choix local, qui reste le repli.
  useEffect((): void => {
    useDisplayStore.getState().hydrate({ fontScale, density, shortcutsEnabled })
  }, [fontScale, density, shortcutsEnabled])
}
