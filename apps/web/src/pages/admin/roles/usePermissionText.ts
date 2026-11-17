// -- Imports bibliothèques --
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import type { PermissionText } from '@/pages/admin/roles/roles.types'

/**
 * Textes d'interface des permissions, indexés par la clé de permission. Une clé ou un domaine sans texte
 * s'affiche tel quel : un catalogue plus récent que l'interface ne casse rien.
 */
export const usePermissionText = (): PermissionText => {
  const { t, i18n } = useTranslation('admin')
  const text = (path: string): string | undefined =>
    i18n.exists(path, { ns: 'admin' }) ? t(path as 'common.retry') : undefined

  return {
    areaLabel: (area: string): string => text(`permissions.areas.${area}`) ?? area,
    keyLabel: (key: string): string => text(`permissions.keys.${key}.label`) ?? key,
    keyDescription: (key: string): string | undefined =>
      text(`permissions.keys.${key}.description`),
  }
}
