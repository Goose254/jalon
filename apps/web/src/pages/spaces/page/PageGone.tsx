// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, type NavigateFunction } from 'react-router'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'

/**
 * Page introuvable (inconnue ou illisible, sans distinction) ou qui n'est plus accessible : l'état vide
 * et le retour à la racine de l'espace.
 */
export const PageGone = ({ rootPath, lost }: { rootPath: string; lost: boolean }): ReactElement => {
  const { t } = useTranslation('spaces')
  const navigate: NavigateFunction = useNavigate()

  return (
    <EmptyState
      title={lost ? t('page.lost.title') : t('page.notFound.title')}
      description={lost ? t('page.lost.text') : t('page.notFound.text')}
      actions={
        <DefaultButton onClick={(): void => void navigate(rootPath)}>
          {t('page.backToSpace')}
        </DefaultButton>
      }
    />
  )
}
