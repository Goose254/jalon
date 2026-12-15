// -- Imports bibliothèques --
import { useEffect, useMemo, useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { Box } from '@mantine/core'
import { useQueryClient, type QueryClient } from '@tanstack/react-query'

// -- Imports internes --
import { IconButton } from '@/components/ui/atoms/buttons/IconButton'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { LazyPageContentView } from '@/components/ui/organisms/editor/page/LazyPageContentView'
import { LazyPageEditor } from '@/components/ui/organisms/editor/page/LazyPageEditor'
import type { PageRefOption } from '@/components/ui/organisms/types/pageEditor.types'
import { useIssueSearch } from '@/hooks/issues/useIssueSearch'
import { usePageCollab } from '@/hooks/spaces/usePageCollab'
import { useRestorePage } from '@/hooks/spaces/usePageMutations'
import { usePageQuery } from '@/hooks/spaces/usePageQueries'
import { useSession } from '@/hooks/useSession'
import { GuestShareBar } from '@/pages/guests/GuestShareBar'
import classes from '@/pages/spaces/page/Page.module.css'
import { PageActions } from '@/pages/spaces/page/PageActions'
import { PageBanners } from '@/pages/spaces/page/PageBanners'
import { PageGone } from '@/pages/spaces/page/PageGone'
import { PageSidePanel } from '@/pages/spaces/page/PageSidePanel'
import { PageSlimBar } from '@/pages/spaces/page/PageSlimBar'
import type { PagePanelProps } from '@/pages/spaces/page/page.types'
import { accessOfPage } from '@/pages/spaces/page/pageAccess.utils'
import { usePagePeople } from '@/pages/spaces/page/usePagePeople'
import { usePageTreeData } from '@/pages/spaces/tree/usePageTreeData'
import { PAGE_KEYS } from '@/services/spaces/spaceKeys'
import { useDocsLayoutStore } from '@/store/useDocsLayoutStore'
import type { DocsLayoutState } from '@/types/shell/docsLayout.types'
import type { PageNode } from '@/types/spaces/spaces.types'

/**
 * Page ouverte : la barre fine (chemin, titre, présence, outils), les bandeaux d'état, l'éditeur collaboratif (ou le
 * contenu en lecture pour une page archivée) et, à sa droite, le panneau des sections quand il est ouvert. La colonne
 * du texte défile seule ; la connexion de co-édition vit ici et se ferme avec la page.
 */
export const PagePanel = ({ space, page, pagePath, rootPath }: PagePanelProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const user = useSession().data
  const access = accessOfPage(space, page)
  const live: boolean = page.archivedAt === null
  const collab = usePageCollab(page.id, live)
  const client: QueryClient = useQueryClient()
  const detail = usePageQuery(page.id)
  const people = usePagePeople(space)
  const searchIssues = useIssueSearch(space.projectId ?? '')
  const tree = usePageTreeData(space.id)
  const restore = useRestorePage()
  const [restoreCount, setRestoreCount] = useState<number>(0)
  const [search, setSearch] = useSearchParams()
  const panelOpen: boolean = useDocsLayoutStore(
    (state: DocsLayoutState): boolean => state.panelOpen,
  )
  const fullWidth: boolean = useDocsLayoutStore(
    (state: DocsLayoutState): boolean => state.fullWidth,
  )
  const closePanel = (): void => useDocsLayoutStore.getState().setPanelOpen(false)
  const requestedTab: string | null = search.get('tab')

  // Une adresse qui nomme un onglet (`?tab=`) ouvre le panneau sur lui, puis l'adresse s'en détache : le panneau
  // retient son onglet et son ouverture lui-même.
  useEffect((): void => {
    if (requestedTab !== null) {
      useDocsLayoutStore.getState().openPanel(requestedTab)
      setSearch(
        (current: URLSearchParams): URLSearchParams => {
          const next: URLSearchParams = new URLSearchParams(current)
          next.delete('tab')

          return next
        },
        { replace: true },
      )
    }
  }, [requestedTab, setSearch])
  const pages: PageRefOption[] = useMemo(
    (): PageRefOption[] =>
      [...tree.byId.values()].map((node: PageNode): PageRefOption => ({
        id: node.id,
        title: node.title,
      })),
    [tree.byId],
  )

  // Le serveur ferme la connexion d'une page devenue dossier ou archivée : la page se relit, pour que l'écran suive
  // (un dossier s'ouvre en liste) avant de dire qu'elle n'est plus accessible.
  const lost: boolean = collab.stop === 'forbidden'
  useEffect((): void => {
    if (lost) {
      void client.invalidateQueries({ queryKey: PAGE_KEYS.all })
    }
  }, [lost, client])

  if (lost && detail.isFetching) {
    return <LoadingState variant="page" />
  }
  if (lost) {
    return (
      <PageGone
        rootPath={rootPath}
        lost
      />
    )
  }

  const editable: boolean =
    access.edit && !collab.readOnly && collab.status === 'connected' && collab.stop === null

  return (
    <Box className={classes['page']}>
      <PageSlimBar
        space={space}
        page={page}
        access={access}
        pagePath={pagePath}
        rootPath={rootPath}
        users={collab.users}
        status={live ? collab.status : null}
        readOnly={live && collab.readOnly}
        actions={
          <PageActions
            space={space}
            page={page}
            access={access}
            pagePath={pagePath}
            rootPath={rootPath}
          />
        }
        panelToggle={
          <IconButton
            label={t('panel.toggle')}
            hint={panelOpen ? t('panel.hintClose') : t('panel.hintOpen')}
            pressed={panelOpen}
            onClick={(): void =>
              panelOpen ? closePanel() : useDocsLayoutStore.getState().setPanelOpen(true)
            }
          >
            <Icon name="panelRight" />
          </IconButton>
        }
      />
      <PageBanners
        page={page}
        access={access}
        status={collab.status}
        readOnly={collab.readOnly}
        downgraded={collab.downgraded}
        restored={collab.restored}
        stop={collab.stop}
        onRetry={collab.retry}
        onRestore={(): void => restore.mutate(page.id)}
        restoring={restore.isPending}
      />
      {page.archivedAt === null && <GuestShareBar target={{ kind: 'page', pageId: page.id }} />}
      <Box className={classes['docBody']}>
        <Box
          className={classes['docMain']}
          data-full={fullWidth ? '' : undefined}
        >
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
                restoreCount={restoreCount + collab.restored}
                label={t('page.editorLabel')}
              />
            )}
          </Box>
        </Box>
        <PageSidePanel
          opened={panelOpen}
          space={space}
          page={page}
          access={access}
          onRestored={(): void => setRestoreCount((count: number): number => count + 1)}
          onClose={closePanel}
        />
      </Box>
    </Box>
  )
}
