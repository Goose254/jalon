// -- Imports bibliothèques --
import { useTranslation } from 'react-i18next'

/**
 * Libellé d'un événement de livraison. Un événement sans texte (un événement plus récent que l'interface) s'affiche
 * sous son nom.
 */
export const useEventLabel = (): ((event: string) => string) => {
  const { t, i18n } = useTranslation('integrations')

  return (event: string): string => {
    const path: string = `webhooks.events.${event}.label`

    return i18n.exists(path, { ns: 'integrations' }) ? t(path as 'common.close') : event
  }
}
