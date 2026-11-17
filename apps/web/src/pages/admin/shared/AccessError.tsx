// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import type { AccessErrorProps } from '@/pages/admin/shared/accessError.types'
import { statusOf } from '@/pages/admin/shared/adminError.utils'
import { conflictReasonOf } from '@/services/admin/authzFailure.utils'
import type { ConflictReasonCode } from '@/services/admin/authzFailure.utils'

const REASON_TEXT = {
  last_admin: 'authz.errors.last_admin',
  role_in_use: 'authz.errors.role_in_use',
  system_role: 'authz.errors.system_role',
  inactive_user: 'authz.errors.inactive_user',
  already_granted: 'authz.errors.already_granted',
  already_member: 'authz.errors.already_member',
  key_taken: 'authz.errors.key_taken',
  name_taken: 'authz.errors.name_taken',
} as const satisfies Record<ConflictReasonCode, string>

/**
 * Message d'une action refusée : motif nommé d'un 409, droits insuffisants ou retirés (403), élément disparu
 * (404), sinon un échec générique. L'interface n'est qu'un guide, le serveur tranche.
 */
export const AccessError = ({ error, forbidden }: AccessErrorProps): ReactElement => {
  const { t } = useTranslation('admin')
  const reason: ConflictReasonCode | undefined = conflictReasonOf(error)
  const status: number | undefined = statusOf(error)

  return (
    <InlineAlert tone="danger">
      {reason !== undefined
        ? t(REASON_TEXT[reason])
        : status === 403
          ? (forbidden ?? t('authz.errors.forbidden'))
          : status === 404
            ? t('authz.errors.notFound')
            : t('authz.errors.generic')}
    </InlineAlert>
  )
}
