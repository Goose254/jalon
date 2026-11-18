// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import type { GitlabErrorProps } from '@/pages/gitlab/shared/gitlab.types'
import { gitlabErrorKey } from '@/services/gitlab/gitlabFailure.utils'

/** Message d'un refus du lien GitLab, en clair et sur place. Le texte vient de l'interface, jamais du serveur. */
export const GitlabError = ({ error }: GitlabErrorProps): ReactElement => {
  const { t } = useTranslation('gitlab')

  return <InlineAlert tone="danger">{t(`errors.${gitlabErrorKey(error)}`)}</InlineAlert>
}
