// -- Imports bibliothèques --
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import type { FailureOverrides } from '@/pages/account/security/types'
import { classifyAccountFailure } from '@/services/account/failure.utils'
import type { AccountFailureKind } from '@/types/account/security.types'

/**
 * Texte d'un échec d'action sur le compte. Un mot de passe actuel refusé (403), une authentification récente expirée
 * (428) et un excès de tentatives (429) ont leur phrase ; `overrides` précise les autres natures pour l'écran qui les distingue.
 */
export const useFailureText = (): ((
  error: Error | null,
  overrides?: FailureOverrides,
) => string | null) => {
  const { t } = useTranslation('account')

  return (error: Error | null, overrides: FailureOverrides = {}): string | null => {
    if (error === null) {
      return null
    }
    const kind: AccountFailureKind = classifyAccountFailure(error)
    const specific: string | undefined = overrides[kind]
    if (specific !== undefined) {
      return specific
    }
    if (kind === 'wrongPassword') {
      return t('errors.wrongPassword')
    }
    if (kind === 'reauthRequired') {
      return t('errors.reauthRequired')
    }

    return kind === 'throttled' ? t('errors.throttled') : t('errors.unknown')
  }
}
