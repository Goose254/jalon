// -- Imports bibliothèques --
import { useMemo, useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, type NavigateFunction } from 'react-router'
import { DndContext, DragOverlay } from '@dnd-kit/core'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { dropCollision } from '@/pages/projects/planning/dropCollision'
import { SpaceError } from '@/pages/spaces/shared/SpaceError'
import { SpaceFailure } from '@/pages/spaces/shared/SpaceFailure'
import { accessOfSpace } from '@/pages/spaces/shared/spaceAccess.utils'
import { ArchivedPagesDialog } from '@/pages/spaces/tree/ArchivedPagesDialog'
import { MovePageDialog } from '@/pages/spaces/tree/MovePageDialog'
import { NewPageDialog } from '@/pages/spaces/tree/NewPageDialog'
import { RestrictionLostDialog } from '@/pages/spaces/tree/RestrictionLostDialog'
import classes from '@/pages/spaces/tree/Tree.module.css'
import { TreeBranch } from '@/pages/spaces/tree/TreeBranch'
import type { PageTreePaneProps, TreeContextValue } from '@/pages/spaces/tree/tree.types'
import { ancestorIdsOf, shiftOf } from '@/pages/spaces/tree/tree.utils'
import { TreeContext } from '@/pages/spaces/tree/treeContext'
import { useMoveFlow } from '@/pages/spaces/tree/useMoveFlow'
import { usePageTreeData } from '@/pages/spaces/tree/usePageTreeData'
import { useTreeDnd } from '@/pages/spaces/tree/useTreeDnd'
import type { MovePageInput, PageNode } from '@/types/spaces/spaces.types'

/**
 * Panneau de l'arbre des pages : la liste dépliable, « Nouvelle page », les pages archivées et le
 * déplacement par glisser-déposer, par boîte ou d'un cran. Un déplacement refusé parce qu'il lèverait des
 * restrictions héritées passe par une confirmation qui le renvoie avec l'accord de les lever.
 */
export const PageTreePane = ({
  space,
  currentId,
  currentAncestors,
  pagePath,
  settingsPath,
  onCollapse,
}: PageTreePaneProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const navigate: NavigateFunction = useNavigate()
  const data = usePageTreeData(space.id)
  const access = accessOfSpace(space)
  const canMove: boolean = space.permissions.includes('page.edit') && !access.archived
  const flow = useMoveFlow()
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set())
  const [shown, setShown] = useState<string>('')
  const [creating, setCreating] = useState<{ parent: PageNode | null } | null>(null)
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
      onNewChild: (parentId: string): void =>
        setCreating({ parent: data.byId.get(parentId) ?? null }),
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
    [space, data, currentId, expanded, pagePath, dnd.drag],
  )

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
      <p
        className={classes['hint']}
        role="status"
      >
        {t('tree.loading')}
      </p>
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
          <TreeBranch
            parentId={null}
            depth={0}
          />
        </nav>
        <DragOverlay>
          {dnd.held !== null && <Box className={classes['overlay']}>{dnd.held.title}</Box>}
        </DragOverlay>
      </DndContext>
    )
  }

  return (
    <TreeContext.Provider value={context}>
      <Box className={classes['pane']}>
        <Box className={classes['head']}>
          <SectionTitle
            level={2}
            className={classes['paneTitle']}
          >
            {t('tree.title')}
          </SectionTitle>
          {settingsPath !== null && (
            <Link
              to={settingsPath}
              className={classes['settingsLink']}
            >
              {t('tree.settings')}
            </Link>
          )}
          <button
            type="button"
            className={classes['collapse']}
            aria-label={t('tree.collapse')}
            title={t('tree.collapse')}
            onClick={onCollapse}
          >
            <Icon name="chevR" />
          </button>
        </Box>
        {(access.create || (!access.archived && space.permissions.includes('page.delete'))) && (
          <Box className={classes['actions']}>
            {access.create && (
              <PrimaryButton
                size="sm"
                onClick={(): void => setCreating({ parent: null })}
              >
                {t('tree.newPage')}
              </PrimaryButton>
            )}
            {!access.archived && space.permissions.includes('page.delete') && (
              <DefaultButton
                size="sm"
                onClick={(): void => setArchivedOpen(true)}
              >
                {t('tree.archivedButton')}
              </DefaultButton>
            )}
          </Box>
        )}
        {data.truncated && <InlineAlert tone="info">{t('tree.truncated')}</InlineAlert>}
        {flow.failure !== null && moving === null && <SpaceError error={flow.failure} />}
        <Box className={classes['body']}>{body}</Box>
      </Box>
      <NewPageDialog
        space={space}
        parent={creating?.parent ?? null}
        opened={creating !== null}
        onClose={(): void => setCreating(null)}
        onCreated={(pageId: string): void => void navigate(pagePath(pageId))}
      />
      <MovePageDialog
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
