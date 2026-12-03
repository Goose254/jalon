// -- Imports bibliothèques --
import { useEffect } from 'react'
import { useMantineColorScheme } from '@mantine/core'

// -- Imports internes --
import { useInstance } from '@/hooks/useInstance'
import type { AuthUser } from '@/types/auth/auth.types'
import { setDefaultTimeZone, setPreferredDateFormat } from '@/utils/date.utils'

/**
 * Applique les préférences d'affichage de la personne connectée : fuseau et format des dates, posés pendant le rendu
 * pour que les écrans qui suivent les écrivent déjà ainsi, et thème, appliqué dès que le compte en a un. Sans choix,
 * le fuseau de l'instance et le thème local du navigateur restent.
 */
export const useApplyPreferences = (user: AuthUser | undefined): void => {
  const instance = useInstance().data
  const { setColorScheme } = useMantineColorScheme()
  const preferences = user?.preferences ?? null
  const theme = preferences?.theme ?? null
  const instanceZone: string | undefined =
    instance?.configured === true ? instance.timezone : undefined

  setDefaultTimeZone(preferences?.timeZone ?? instanceZone)
  setPreferredDateFormat(preferences?.dateFormat ?? undefined)

  useEffect((): void => {
    if (theme !== null) {
      setColorScheme(theme)
    }
  }, [theme, setColorScheme])
}
