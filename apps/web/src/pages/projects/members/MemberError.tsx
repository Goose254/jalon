// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { memberErrorKey } from '@/pages/projects/members/memberError.utils'
import type { MemberErrorProps } from '@/pages/projects/members/members.types'

/** Message d'un refus sur les membres, en clair et sur place. */
export const MemberError = ({ error }: MemberErrorProps): ReactElement => {
  const { t } = useTranslation('projects')

  return <InlineAlert tone="danger">{t(`members.errors.${memberErrorKey(error)}`)}</InlineAlert>
}
