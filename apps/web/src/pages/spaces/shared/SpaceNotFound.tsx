// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, type NavigateFunction } from 'react-router'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { ROUTES } from '@/router/constants'

/** Espace inconnu ou illisible : le même état pour les deux, rien n'y dit lequel. */
export const SpaceNotFound = (): ReactElement => {
  const { t } = useTranslation('spaces')
  const navigate: NavigateFunction = useNavigate()

  return (
    <EmptyState
      title={t('notFound.title')}
      description={t('notFound.text')}
      actions={
        <DefaultButton onClick={(): void => void navigate(ROUTES.spaces)}>
          {t('notFound.back')}
        </DefaultButton>
      }
    />
  )
}
