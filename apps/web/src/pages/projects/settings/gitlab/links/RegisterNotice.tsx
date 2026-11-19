// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { GitlabError } from '@/pages/gitlab/shared/GitlabError'
import type { RegisterNoticeProps } from '@/pages/projects/settings/gitlab/links/links.types'

/** Où en est l'enregistrement d'un webhook sur un dépôt lié sans webhook : en cours, refusé avec son motif, ou fait. */
export const RegisterNotice = ({
  pending,
  done,
  error,
}: RegisterNoticeProps): ReactElement | null => {
  const { t } = useTranslation('gitlab')

  if (pending !== null) {
    return (
      <InlineAlert tone="info">{t('links.register.pending', { repository: pending })}</InlineAlert>
    )
  }
  if (error !== null) {
    return <GitlabError error={error} />
  }

  return done === null ? null : (
    <InlineAlert tone="ok">{t('links.register.done', { repository: done })}</InlineAlert>
  )
}
