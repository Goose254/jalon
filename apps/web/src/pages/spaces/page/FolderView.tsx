// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, type NavigateFunction } from 'react-router'
import type { PageKind } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { ListingTable } from '@/pages/spaces/page/ListingTable'
import classes from '@/pages/spaces/page/Page.module.css'
import { PageActions } from '@/pages/spaces/page/PageActions'
import { PageSlimBar } from '@/pages/spaces/page/PageSlimBar'
import { openNewPage } from '@/pages/spaces/page/newPage.utils'
import type { FolderViewProps } from '@/pages/spaces/page/page.types'
import { accessOfPage } from '@/pages/spaces/page/pageAccess.utils'
import { RelationsSection } from '@/pages/spaces/page/relations/RelationsSection'
import { NewPageDialog } from '@/pages/spaces/tree/NewPageDialog'
import type { PageNode } from '@/types/spaces/spaces.types'

/**
 * Dossier ouvert : la barre fine, puis son contenu en liste avec les mêmes actions de création, et ses liens. Un dossier
 * n'a ni éditeur, ni versions, ni commentaires, ni pièces jointes.
 */
export const FolderView = ({ space, page, pagePath, rootPath }: FolderViewProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const navigate: NavigateFunction = useNavigate()
  const access = accessOfPage(space, page)
  const [creating, setCreating] = useState<PageKind | null>(null)
  const self: PageNode = {
    id: page.id,
    parentId: page.parentId,
    title: page.title,
    kind: page.kind,
    icon: page.icon,
    iconColor: page.iconColor,
    rank: page.rank,
    viewRestricted: page.viewRestricted,
    editRestricted: page.editRestricted,
  }

  return (
    <Box className={classes['page']}>
      <PageSlimBar
        space={space}
        page={page}
        access={access}
        pagePath={pagePath}
        rootPath={rootPath}
        users={[]}
        status={null}
        readOnly={false}
        actions={
          <PageActions
            space={space}
            page={page}
            access={access}
            pagePath={pagePath}
            rootPath={rootPath}
          />
        }
      />
      <Box className={classes['docBody']}>
        <Box className={classes['docMain']}>
          <Box className={classes['folderBody']}>
            {access.create && (
              <Box className={classes['folderActions']}>
                <PrimaryButton
                  size="sm"
                  onClick={(): void => setCreating('page')}
                >
                  {t('folder.newPage')}
                </PrimaryButton>
                <SecondaryButton
                  size="sm"
                  onClick={(): void => setCreating('folder')}
                >
                  {t('folder.newFolder')}
                </SecondaryButton>
              </Box>
            )}
            <ListingTable
              space={space}
              folderId={page.id}
              pagePath={pagePath}
            />
            <RelationsSection
              page={page}
              access={access}
              people={[]}
              projectId={space.projectId}
            />
          </Box>
        </Box>
      </Box>
      <NewPageDialog
        space={space}
        kind={creating ?? 'page'}
        parent={self}
        opened={creating !== null}
        onClose={(): void => setCreating(null)}
        onCreated={(id: string): void => openNewPage(navigate, pagePath(id))}
      />
    </Box>
  )
}
