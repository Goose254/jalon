// -- Imports bibliothèques --
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { useInstanceName } from '@/hooks/useInstance'

/** Titre de l'onglet du navigateur : le titre de la page suivi du nom de l'instance, ou le nom seul sans titre. */
export const useDocumentTitle = (title: string): void => {
  const { t } = useTranslation()
  const appName: string = useInstanceName(t('shell.appName'))

  useEffect((): void => {
    document.title = title === '' ? appName : `${title} - ${appName}`
  }, [title, appName])
}
