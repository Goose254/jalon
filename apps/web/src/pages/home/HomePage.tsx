// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, type NavigateFunction } from 'react-router'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { PageHeader } from '@/components/ui/molecules/cards/PageHeader'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { useSession } from '@/hooks/useSession'
import { ROUTES } from '@/router/constants'

/** Accueil : aucune fonction de projet n'existe encore, l'état vide le dit sans données inventées. */
export const HomePage = (): ReactElement => {
  const { t } = useTranslation()
  const navigate: NavigateFunction = useNavigate()
  const isAdmin: boolean = useSession().data?.isInstanceAdmin ?? false

  return (
    <>
      <PageHeader title={t('home.title')} />
      <EmptyState
        title={t('home.emptyTitle')}
        description={isAdmin ? t('home.emptyTextAdmin') : t('home.emptyText')}
        actions={
          <>
            {isAdmin && (
              <PrimaryButton
                leftSection={<Icon name="plus" />}
                onClick={(): void => void navigate(ROUTES.adminUsers)}
              >
                {t('home.invite')}
              </PrimaryButton>
            )}
            <DefaultButton
              disabled
              title={t('ui.soonTitle')}
            >
              {t('home.createProject')}
            </DefaultButton>
          </>
        }
      />
    </>
  )
}
