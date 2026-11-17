// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { savedFilterErrorKey } from '@/pages/projects/tickets/filters/saved/savedFilters.utils'

/** Refus d'une action sur un filtre enregistré, expliqué en clair et sur place. */
export const SavedFilterError = ({ error }: { error: Error }): ReactElement => {
  const { t } = useTranslation('tickets')

  return (
    <InlineAlert tone="danger">{t(`list.saved.errors.${savedFilterErrorKey(error)}`)}</InlineAlert>
  )
}
