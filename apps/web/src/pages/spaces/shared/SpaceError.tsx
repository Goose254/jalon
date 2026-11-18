// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { spaceErrorKey } from '@/pages/spaces/shared/spaceError.utils'

/** Message d'un refus de l'API des espaces et des pages, en clair et sur place. */
export const SpaceError = ({ error }: { error: unknown }): ReactElement => {
  const { t } = useTranslation('spaces')

  return (
    <InlineAlert tone="danger">
      {t(`errors.${spaceErrorKey(error)}` as 'errors.generic')}
    </InlineAlert>
  )
}
