// -- Imports bibliothèques --
import { useMemo, useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, type NavigateFunction } from 'react-router'
import { DndContext, DragOverlay } from '@dnd-kit/core'
import type { PageKind } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { useFavouritesQuery } from '@/hooks/spaces/usePageQueries'
import { useRecentPages } from '@/hooks/spaces/useRecentPages'
import { dropCollision } from '@/pages/projects/planning/dropCollision'
import { MarkdownImportDialog } from '@/pages/spaces/import/MarkdownImportDialog'
import type { ImportParent } from '@/pages/spaces/import/import.types'
import { openNewPage } from '@/pages/spaces/page/newPage.utils'
import { SpaceError } from '@/pages/spaces/shared/SpaceError'
import { SpaceFailure } from '@/pages/spaces/shared/SpaceFailure'
import { accessOfSpace } from '@/pages/spaces/shared/spaceAccess.utils'
import { FilterResults } from '@/pages/spaces/sidebar/FilterResults'
import { PinnedGroup } from '@/pages/spaces/sidebar/PinnedGroup'
import { SidebarHeader } from '@/pages/spaces/sidebar/SidebarHeader'
import { TreeFilter } from '@/pages/spaces/sidebar/TreeFilter'
import { foldText } from '@/pages/spaces/sidebar/foldText.utils'
import { frameOf } from '@/pages/spaces/sidebar/spaceFrame.utils'
import { ArchivedPagesDialog } from '@/pages/spaces/tree/ArchivedPagesDialog'
import { MovePageDialog } from '@/pages/spaces/tree/MovePageDialog'
import { NewPageDialog } from '@/pages/spaces/tree/NewPageDialog'
import { RestrictionLostDialog } from '@/pages/spaces/tree/RestrictionLostDialog'
import classes from '@/pages/spaces/tree/Tree.module.css'
import { TreeActions } from '@/pages/spaces/tree/TreeActions'
import { TreeBranch } from '@/pages/spaces/tree/TreeBranch'
import type { PageTreePaneProps, TreeContextValue, TreeData } from '@/pages/spaces/tree/tree.types'
import { ancestorIdsOf, shiftOf } from '@/pages/spaces/tree/tree.utils'
import { TreeContext } from '@/pages/spaces/tree/treeContext'
import { useMoveFlow } from '@/pages/spaces/tree/useMoveFlow'
import { usePageTreeData } from '@/pages/spaces/tree/usePageTreeData'
import { useTreeDnd } from '@/pages/spaces/tree/useTreeDnd'
import { useTreeKeys } from '@/pages/spaces/tree/useTreeKeys'
import type { MovePageInput, PageNode, ReferenceItem } from '@/types/spaces/spaces.types'

/**
 * Section « Pages » de la navigation : l'espace, « Nouvelle page », « Nouveau dossier » et l'import de fichiers
 * Markdown, le filtre par titre, les
 * favoris et les récentes, puis l'arbre dépliable et sa gestion au clavier, les pages archivées et le déplacement
 * par glisser-déposer, par boîte ou d'un cran. Un déplacement refusé parce qu'il lèverait des restrictions héritées
 * passe par une confirmation qui le renvoie avec l'accord de les lever. Seule la liste défile.
 */
export const PageTreePane = ({
  space,
  currentId,
  currentAncestors,
  pagePath,
  rootPath,
  settingsPath,
}: PageTreePaneProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const navigate: NavigateFunction = useNavigate()
  const data = usePageTreeData(space.id)
  const access = accessOfSpace(space)
  const canMove: boolean = space.permissions.includes('page.edit') && !access.archived
  const flow = useMoveFlow()
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set())
  const [shown, setShown] = useState<string>('')
  const [creating, setCreating] = useState<{ parent: PageNode | null; kind: PageKind } | null>(null)
  const [importing, setImporting] = useState<{ parent: ImportParent } | null>(null)
  const [filter, setFilter] = useState<string>('')
  const [roving, setRoving] = useState<string | null>(null)
  const favourites: ReferenceItem[] = (useFavouritesQuery().data ?? []).filter(
    (item: ReferenceItem): boolean => item.kind === 'page' && item.spaceId === space.id,
  )
  const recents: ReferenceItem[] = useRecentPages().filter(
    (item: ReferenceItem): boolean => item.kind === 'page' && item.spaceId === space.id,
  )
  const [moving, setMoving] = useState<PageNode | null>(null)
  const [archivedOpen, setArchivedOpen] = useState<boolean>(false)

  // Le chemin de la page ouverte se déplie quand la page change ou que ses ancêtres sont connus.
  const path: readonly string[] =
    currentId !== null && data.mode === 'full'
      ? ancestorIdsOf(data.byId, currentId)
      : currentAncestors
  const pathKey: string = `${currentId ?? ''}:${path.join(',')}`
  if (pathKey !== shown) {
    setShown(pathKey)
    if (path.length > 0) {
      setExpanded(
        (current: ReadonlySet<string>): ReadonlySet<string> => new Set([...current, ...path]),
      )
    }
  }

  const requestMove = (request: MovePageInput): void =>
    flow.request(request, (): void => {
      setMoving(null)
      if (request.parentId !== null) {
        setExpanded(
          (current: ReadonlySet<string>): ReadonlySet<string> =>
            new Set([...current, request.parentId as string]),
        )
      }
    })

  const dnd = useTreeDnd({ access, canMove, data, onMove: requestMove })

  const context: TreeContextValue = useMemo(
    (): TreeContextValue => ({
      space,
      access,
      data,
      currentId,
      expanded,
      toggle: (pageId: string): void =>
        setExpanded((current: ReadonlySet<string>): ReadonlySet<string> => {
          const next: Set<string> = new Set(current)
          if (!next.delete(pageId)) {
            next.add(pageId)
          }

          return next
        }),
      pagePath,
      drag: dnd.drag,
      entryId: roving ?? currentId ?? data.byParent.get(null)?.[0]?.id ?? null,
      setRoving,
      onNewChild: (parentId: string, kind: PageKind): void =>
        setCreating({ parent: data.byId.get(parentId) ?? null, kind }),
      onImport: (parent: PageNode): void => setImporting({ parent }),
      onMoveDialog: setMoving,
      onShift: (page: PageNode, siblings: readonly PageNode[], direction: -1 | 1): void => {
        const request: MovePageInput | null = shiftOf(page, siblings, direction)
        if (request !== null) {
          requestMove(request)
        }
      },
    }),
    // Les actions lisent l'état courant à l'appel ; le contexte suit les données qui changent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [space, data, currentId, expanded, pagePath, dnd.drag, roving],
  )

  const frame = frameOf(space)
  const onKeyDown = useTreeKeys(
    context.toggle,
    (link: HTMLElement): boolean | undefined => {
      const value: string | null | undefined = link
        .closest('[role="treeitem"]')
        ?.getAttribute('aria-expanded')

      return value === null || value === undefined ? undefined : value === 'true'
    },
    (link: HTMLElement): string | null => idOfLink(link, data),
  )
  const filtering: boolean = filter.trim() !== ''

  let body: ReactElement
  if (data.isError) {
    body = (
      <SpaceFailure
        error={data.error}
        onRetry={data.refetch}
      />
    )
  } else if (data.isPending) {
    body = (
      <LoadingState
        variant="section"
        label={t('tree.loading')}
      />
    )
  } else if (filtering) {
    body = (
      <FilterResults
        nodes={[...data.byId.values()]}
        byId={data.byId}
        query={foldText(filter)}
        pagePath={pagePath}
        currentId={currentId}
      />
    )
  } else if (data.mode === 'full' && data.byId.size === 0) {
    body = <p className={classes['hint']}>{t('tree.empty')}</p>
  } else {
    body = (
      <DndContext
        sensors={dnd.sensors}
        collisionDetection={dropCollision}
        accessibility={{ announcements: dnd.announcements }}
        onDragStart={dnd.onDragStart}
        onDragMove={dnd.onDragMove}
        onDragEnd={dnd.onDragEnd}
        onDragCancel={dnd.onDragCancel}
      >
        <nav aria-label={t('tree.label')}>
          {/* Un arbre au sens du clavier : le conteneur lit les flèches et la saisie au fil des liens. */}
          <Box
            role="tree"
            tabIndex={-1}
            aria-label={t('tree.label')}
            onKeyDown={onKeyDown}
          >
            <TreeBranch
              parentId={null}
              depth={0}
            />
          </Box>
        </nav>
        <DragOverlay>
          {dnd.held !== null && <Box className={classes['overlay']}>{dnd.held.title}</Box>}
        </DragOverlay>
      </DndContext>
    )
  }

  const canArchive: boolean = !access.archived && space.permissions.includes('page.delete')

  return (
    <TreeContext.Provider value={context}>
      <Box className={classes['pane']}>
        <SidebarHeader
          space={space}
          frame={{ rootPath, pagePath, settingsPath: settingsPath ?? frame.settingsPath }}
        />
        {access.create && (
          <TreeActions
            onNew={(kind: PageKind): void => setCreating({ parent: null, kind })}
            onImport={(): void => setImporting({ parent: null })}
          />
        )}
        <TreeFilter
          value={filter}
          onChange={setFilter}
        />
        {data.truncated && <InlineAlert tone="info">{t('tree.truncated')}</InlineAlert>}
        {flow.failure !== null && moving === null && <SpaceError error={flow.failure} />}
        <Box className={classes['body']}>
          {!filtering && (
            <>
              <PinnedGroup
                title={t('sidebar.favourites')}
                items={favourites}
                pagePath={pagePath}
                currentId={currentId}
                initiallyOpen
              />
              <PinnedGroup
                title={t('sidebar.recents')}
                items={recents}
                pagePath={pagePath}
                currentId={currentId}
                initiallyOpen={false}
              />
            </>
          )}
          {body}
        </Box>
        {canArchive && (
          <Box className={classes['footer']}>
            <DefaultButton
              size="sm"
              onClick={(): void => setArchivedOpen(true)}
            >
              {t('tree.archivedButton')}
            </DefaultButton>
          </Box>
        )}
      </Box>
      <NewPageDialog
        space={space}
        kind={creating?.kind ?? 'page'}
        parent={creating?.parent ?? null}
        opened={creating !== null}
        onClose={(): void => setCreating(null)}
        onCreated={(pageId: string): void => openNewPage(navigate, pagePath(pageId))}
      />
      <MarkdownImportDialog
        space={space}
        parent={importing?.parent ?? null}
        opened={importing !== null}
        onClose={(): void => setImporting(null)}
        onOpen={(pageId: string): void => void navigate(pagePath(pageId))}
      />
      <MovePageDialog
        space={space}
        canChangeSpace={canArchive}
        page={flow.lost === null ? moving : null}
        data={data}
        pending={flow.pending}
        error={flow.failure}
        onClose={(): void => {
          setMoving(null)
          flow.dismiss()
        }}
        onMove={requestMove}
      />
      <RestrictionLostDialog
        request={flow.lost?.request ?? null}
        kinds={flow.lost?.kinds ?? []}
        canRelease={space.permissions.includes('page.restrict')}
        pending={flow.pending}
        onConfirm={requestMove}
        onCancel={flow.dismiss}
      />
      <ArchivedPagesDialog
        space={space}
        opened={archivedOpen}
        onClose={(): void => setArchivedOpen(false)}
      />
    </TreeContext.Provider>
  )
}

/** L'identifiant de page d'un lien de l'arbre : celui de son adresse, retrouvé parmi les pages connues. */
const idOfLink = (link: HTMLElement, data: TreeData): string | null => {
  const href: string = link.getAttribute('href') ?? ''
  const last: string = decodeURIComponent(href.split('/').pop() ?? '')

  return data.byId.has(last) ? last : null
}
