// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, type NavigateFunction } from 'react-router'
import type { PageKind } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { MarkdownImportDialog } from '@/pages/spaces/import/MarkdownImportDialog'
import { ListingTable } from '@/pages/spaces/page/ListingTable'
import classes from '@/pages/spaces/page/Page.module.css'
import { PageView } from '@/pages/spaces/page/PageView'
import { openNewPage } from '@/pages/spaces/page/newPage.utils'
import type { SpaceWorkspaceProps } from '@/pages/spaces/page/page.types'
import { accessOfSpace } from '@/pages/spaces/shared/spaceAccess.utils'
import { NewPageDialog } from '@/pages/spaces/tree/NewPageDialog'
import { usePageTreeData } from '@/pages/spaces/tree/usePageTreeData'

/**
 * L'espace : la page ou le dossier ouvert, qui prend toute la largeur (l'arbre des pages est dans la navigation).
 * Sans page ouverte, la racine de l'espace s'affiche en liste ou, faute de page, en état d'accueil. Un espace archivé le
 * dit au-dessus et n'offre aucune écriture.
 */
export const SpaceWorkspace = ({
  space,
  pageId,
  pagePath,
  rootPath,
}: SpaceWorkspaceProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const navigate: NavigateFunction = useNavigate()
  const access = accessOfSpace(space)
  const data = usePageTreeData(space.id)
  const [creating, setCreating] = useState<PageKind | null>(null)
  const [importing, setImporting] = useState<boolean>(false)
  const empty: boolean = data.byId.size === 0 && !data.isPending

  return (
    <Box className={classes['workspace']}>
      {access.archived && <InlineAlert tone="info">{t('space.archivedBanner')}</InlineAlert>}
      {pageId !== null ? (
        <PageView
          space={space}
          pageId={pageId}
          pagePath={pagePath}
          rootPath={rootPath}
        />
      ) : empty ? (
        <EmptyState
          title={t('space.empty.title')}
          description={access.create ? t('space.empty.textCreate') : t('space.empty.text')}
          actions={
            access.create ? (
              <PrimaryButton onClick={(): void => setCreating('page')}>
                {t('tree.newPage')}
              </PrimaryButton>
            ) : undefined
          }
        />
      ) : (
        <Box className={classes['docMain']}>
          <Box className={classes['folderBody']}>
            <SectionTitle level={2}>{space.name}</SectionTitle>
            {access.create && (
              <Box className={classes['folderActions']}>
                <PrimaryButton
                  size="sm"
                  onClick={(): void => setCreating('page')}
                >
                  {t('tree.newPage')}
                </PrimaryButton>
                <SecondaryButton
                  size="sm"
                  onClick={(): void => setCreating('folder')}
                >
                  {t('tree.newFolder')}
                </SecondaryButton>
                <DefaultButton
                  size="sm"
                  onClick={(): void => setImporting(true)}
                >
                  {t('tree.importButton')}
                </DefaultButton>
              </Box>
            )}
            <p className={classes['note']}>{t('space.pick.text')}</p>
            <ListingTable
              space={space}
              folderId={null}
              pagePath={pagePath}
            />
          </Box>
        </Box>
      )}
      <NewPageDialog
        space={space}
        kind={creating ?? 'page'}
        parent={null}
        opened={creating !== null}
        onClose={(): void => setCreating(null)}
        onCreated={(id: string): void => openNewPage(navigate, pagePath(id))}
      />
      <MarkdownImportDialog
        space={space}
        parent={null}
        opened={importing}
        onClose={(): void => setImporting(false)}
        onOpen={(id: string): void => void navigate(pagePath(id))}
      />
    </Box>
  )
}
