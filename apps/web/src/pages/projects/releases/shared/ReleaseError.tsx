// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { releaseErrorKey } from '@/pages/projects/releases/shared/releaseError.utils'
import type { ReleaseErrorProps } from '@/pages/projects/releases/shared/shared.types'

/** Message d'un refus sur une version, en clair et sur place. */
export const ReleaseError = ({ error }: ReleaseErrorProps): ReactElement => {
  const { t } = useTranslation('releases')

  return <InlineAlert tone="danger">{t(`errors.${releaseErrorKey(error)}`)}</InlineAlert>
}
