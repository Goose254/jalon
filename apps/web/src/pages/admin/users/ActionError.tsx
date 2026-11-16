// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { isConflict, isForbidden } from '@/pages/admin/shared/adminError.utils'
import type { ActionErrorProps } from '@/pages/admin/users/users.types'

/** Message d'une action refusée : règle de protection (409), droits retirés (403) ou échec générique. */
export const ActionError = ({ error }: ActionErrorProps): ReactElement => {
  const { t } = useTranslation('admin')

  return (
    <InlineAlert tone="danger">
      {isConflict(error)
        ? t('detail.actions.conflict')
        : isForbidden(error)
          ? t('detail.actions.forbidden')
          : t('detail.actions.generic')}
    </InlineAlert>
  )
}
