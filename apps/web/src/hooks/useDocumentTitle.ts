// -- Imports bibliothèques --
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

/** Titre de l'onglet du navigateur : le titre de la page suivi du nom de l'application, ou le nom seul sans titre. */
export const useDocumentTitle = (title: string): void => {
  const { t } = useTranslation()
  const appName: string = t('shell.appName')

  useEffect((): void => {
    document.title = title === '' ? appName : `${title} - ${appName}`
  }, [title, appName])
}
