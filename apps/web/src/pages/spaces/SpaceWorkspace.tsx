// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, type NavigateFunction } from 'react-router'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { usePageQuery } from '@/hooks/spaces/usePageQueries'
import { SpaceLayout } from '@/pages/spaces/SpaceLayout'
import { PageView } from '@/pages/spaces/page/PageView'
import type { SpaceWorkspaceProps } from '@/pages/spaces/page/page.types'
import { accessOfSpace } from '@/pages/spaces/shared/spaceAccess.utils'
import { NewPageDialog } from '@/pages/spaces/tree/NewPageDialog'
import { PageTreePane } from '@/pages/spaces/tree/PageTreePane'
import { usePageTreeData } from '@/pages/spaces/tree/usePageTreeData'

/**
 * L'espace : l'arbre des pages à gauche, la page à droite ou, sans page ouverte, un état d'accueil (espace vide ou
 * invitation à choisir une page). Un espace archivé le dit au-dessus des deux panneaux, et n'offre aucune écriture.
 */
export const SpaceWorkspace = ({
  space,
  pageId,
  pagePath,
  rootPath,
  settingsPath,
  inProject = false,
}: SpaceWorkspaceProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const navigate: NavigateFunction = useNavigate()
  const access = accessOfSpace(space)
  const data = usePageTreeData(space.id)
  const page = usePageQuery(pageId ?? '')
  const [creating, setCreating] = useState<boolean>(false)

  return (
    <>
      {access.archived && <InlineAlert tone="info">{t('space.archivedBanner')}</InlineAlert>}
      <SpaceLayout
        inProject={inProject}
        tree={(collapse: () => void): ReactElement => (
          <PageTreePane
            space={space}
            currentId={pageId}
            currentAncestors={(page.data?.ancestors ?? []).map(
              (ancestor: { id: string }): string => ancestor.id,
            )}
            pagePath={pagePath}
            settingsPath={settingsPath}
            onCollapse={collapse}
          />
        )}
      >
        {pageId !== null ? (
          <PageView
            space={space}
            pageId={pageId}
            pagePath={pagePath}
            rootPath={rootPath}
          />
        ) : (
          <EmptyState
            title={
              data.byId.size === 0 && !data.isPending
                ? t('space.empty.title')
                : t('space.pick.title')
            }
            description={
              data.byId.size === 0 && !data.isPending
                ? access.create
                  ? t('space.empty.textCreate')
                  : t('space.empty.text')
                : t('space.pick.text')
            }
            actions={
              access.create && data.byId.size === 0 && !data.isPending ? (
                <PrimaryButton onClick={(): void => setCreating(true)}>
                  {t('tree.newPage')}
                </PrimaryButton>
              ) : undefined
            }
          />
        )}
      </SpaceLayout>
      <NewPageDialog
        space={space}
        parent={null}
        opened={creating}
        onClose={(): void => setCreating(false)}
        onCreated={(id: string): void => void navigate(pagePath(id))}
      />
    </>
  )
}
