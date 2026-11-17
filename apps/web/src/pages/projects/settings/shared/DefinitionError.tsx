// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { definitionErrorKey } from '@/pages/projects/settings/shared/definitionError.utils'
import type { DefinitionErrorProps } from '@/pages/projects/settings/shared/shared.types'

/** Message d'un refus sur une définition, en clair et sur place. */
export const DefinitionError = ({ error }: DefinitionErrorProps): ReactElement => {
  const { t } = useTranslation('projectSettings')

  return <InlineAlert tone="danger">{t(`errors.${definitionErrorKey(error)}`)}</InlineAlert>
}
