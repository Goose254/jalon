// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, type NavigateFunction } from 'react-router'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { ROUTES } from '@/router/constants'

/** Page d'un projet inconnu ou illisible : la même pour les deux, rien n'y dit lequel des deux. */
export const ProjectNotFound = (): ReactElement => {
  const { t } = useTranslation('projects')
  const navigate: NavigateFunction = useNavigate()

  return (
    <EmptyState
      title={t('notFound.title')}
      description={t('notFound.text')}
      actions={
        <DefaultButton onClick={(): void => void navigate(ROUTES.projects)}>
          {t('common.back')}
        </DefaultButton>
      }
    />
  )
}
