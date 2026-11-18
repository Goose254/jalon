// -- Imports bibliothèques --
import { useMemo, useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { LazyPageContentView } from '@/components/ui/organisms/editor/page/LazyPageContentView'
import { LazyPageEditor } from '@/components/ui/organisms/editor/page/LazyPageEditor'
import type { PageRefOption } from '@/components/ui/organisms/types/pageEditor.types'
import { useIssueSearch } from '@/hooks/issues/useIssueSearch'
import { usePageCollab } from '@/hooks/spaces/usePageCollab'
import { useRestorePage } from '@/hooks/spaces/usePageMutations'
import { useSession } from '@/hooks/useSession'
import { ArchivePageDialog } from '@/pages/spaces/page/ArchivePageDialog'
import classes from '@/pages/spaces/page/Page.module.css'
import { PageActionsMenu } from '@/pages/spaces/page/PageActionsMenu'
import { PageBanners } from '@/pages/spaces/page/PageBanners'
import { PageGone } from '@/pages/spaces/page/PageGone'
import { PageSections } from '@/pages/spaces/page/PageSections'
import { PageTitleBar } from '@/pages/spaces/page/PageTitleBar'
import type { PagePanelProps } from '@/pages/spaces/page/page.types'
import { accessOfPage } from '@/pages/spaces/page/pageAccess.utils'
import { RestrictionsDialog } from '@/pages/spaces/page/restrictions/RestrictionsDialog'
import { usePagePeople } from '@/pages/spaces/page/usePagePeople'
import { MovePageDialog } from '@/pages/spaces/tree/MovePageDialog'
import { RestrictionLostDialog } from '@/pages/spaces/tree/RestrictionLostDialog'
import { useMoveFlow } from '@/pages/spaces/tree/useMoveFlow'
import { usePageTreeData } from '@/pages/spaces/tree/usePageTreeData'
import type { MovePageInput, PageNode } from '@/types/spaces/spaces.types'

/**
 * Page ouverte : titre et présence, bandeaux d'état, éditeur collaboratif (ou contenu en lecture pour une page
 * archivée), puis les sections. La connexion de co-édition vit ici et se ferme avec la page.
 */
export const PagePanel = ({ space, page, pagePath, rootPath }: PagePanelProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const user = useSession().data
  const access = accessOfPage(space, page)
  const live: boolean = page.archivedAt === null
  const collab = usePageCollab(page.id, live)
  const people = usePagePeople(space)
  const searchIssues = useIssueSearch(space.projectId ?? '')
  const tree = usePageTreeData(space.id)
  const flow = useMoveFlow()
  const restore = useRestorePage()
  const [restoreCount, setRestoreCount] = useState<number>(0)
  const [restrictions, setRestrictions] = useState<boolean>(false)
  const [archiving, setArchiving] = useState<boolean>(false)
  const [moving, setMoving] = useState<boolean>(false)
  const pages: PageRefOption[] = useMemo(
    (): PageRefOption[] =>
      [...tree.byId.values()].map((node: PageNode): PageRefOption => ({
        id: node.id,
        title: node.title,
      })),
    [tree.byId],
  )

  if (collab.stop === 'forbidden') {
    return (
      <PageGone
        rootPath={rootPath}
        lost
      />
    )
  }

  const editable: boolean =
    access.edit && !collab.readOnly && collab.status === 'connected' && collab.stop === null
  const self: PageNode | undefined = tree.byId.get(page.id)

  return (
    <Box className={classes['page']}>
      <PageTitleBar
        space={space}
        page={page}
        access={access}
        pagePath={pagePath}
        rootPath={rootPath}
        users={collab.users}
        status={live ? collab.status : null}
        readOnly={live && collab.readOnly}
        actions={
          <PageActionsMenu
            page={page}
            space={space}
            access={access}
            onRestrictions={(): void => setRestrictions(true)}
            onMove={(): void => setMoving(true)}
            onArchive={(): void => setArchiving(true)}
          />
        }
      />
      <PageBanners
        page={page}
        access={access}
        status={collab.status}
        readOnly={collab.readOnly}
        downgraded={collab.downgraded}
        stop={collab.stop}
        onRetry={collab.retry}
        onRestore={(): void => restore.mutate(page.id)}
        restoring={restore.isPending}
      />
      <Box className={classes['editorFrame']}>
        {!live ? (
          <LazyPageContentView
            pageId={page.id}
            content={page.content}
            label={t('page.editorLabel')}
          />
        ) : collab.session === null ? (
          <p
            className={classes['note']}
            role="status"
          >
            {t('page.connecting')}
          </p>
        ) : (
          <LazyPageEditor
            pageId={page.id}
            session={collab.session}
            identity={{ userId: user?.id ?? '', name: user?.displayName ?? '' }}
            editable={editable}
            canEdit={access.edit && !collab.readOnly}
            members={people}
            searchIssues={space.projectId === null ? undefined : searchIssues}
            pages={pages}
            restoreCount={restoreCount}
            label={t('page.editorLabel')}
          />
        )}
      </Box>
      <PageSections
        space={space}
        page={page}
        access={access}
        onRestored={(): void => setRestoreCount((count: number): number => count + 1)}
      />
      <RestrictionsDialog
        space={space}
        page={page}
        opened={restrictions}
        onClose={(): void => setRestrictions(false)}
        pagePath={pagePath}
      />
      <ArchivePageDialog
        page={archiving ? page : null}
        rootPath={rootPath}
        onClose={(): void => setArchiving(false)}
      />
      <MovePageDialog
        page={moving && flow.lost === null && self !== undefined ? self : null}
        data={tree}
        pending={flow.pending}
        error={flow.failure}
        onClose={(): void => {
          setMoving(false)
          flow.dismiss()
        }}
        onMove={(request: MovePageInput): void =>
          flow.request(request, (): void => setMoving(false))
        }
      />
      <RestrictionLostDialog
        request={flow.lost?.request ?? null}
        kinds={flow.lost?.kinds ?? []}
        canRelease={space.permissions.includes('page.restrict')}
        pending={flow.pending}
        onConfirm={(request: MovePageInput): void =>
          flow.request(request, (): void => setMoving(false))
        }
        onCancel={flow.dismiss}
      />
    </Box>
  )
}
