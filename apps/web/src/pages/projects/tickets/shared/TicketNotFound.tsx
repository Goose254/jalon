// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, type NavigateFunction } from 'react-router'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { ROUTES } from '@/router/constants'

/** Page d'un ticket inconnu ou illisible : la même pour les deux, rien n'y dit lequel des deux. */
export const TicketNotFound = (): ReactElement => {
  const { t } = useTranslation('tickets')
  const navigate: NavigateFunction = useNavigate()

  return (
    <EmptyState
      title={t('notFound.title')}
      description={t('notFound.text')}
      actions={
        <DefaultButton onClick={(): void => void navigate(ROUTES.projects)}>
          {t('notFound.back')}
        </DefaultButton>
      }
    />
  )
}
