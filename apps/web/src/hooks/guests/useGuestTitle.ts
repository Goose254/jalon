// -- Imports bibliothèques --
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

/**
 * Titre de l'onglet dans l'espace invité : le titre suivi du nom de l'application. Le nom de l'instance n'est pas lu,
 * pour que l'espace invité n'appelle aucune route hors de la sienne.
 */
export const useGuestTitle = (title: string): void => {
  const { t } = useTranslation()
  const appName: string = t('shell.appName')

  useEffect((): void => {
    document.title = `${title} - ${appName}`
  }, [title, appName])
}
