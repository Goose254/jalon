// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useDraggable, useDroppable } from '@dnd-kit/core'
import { Box } from '@mantine/core'

// -- Imports internes --
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { ActionMenu } from '@/components/ui/molecules/menus/ActionMenu'
import type { ActionMenuItem } from '@/components/ui/molecules/types/menu.types'
import classes from '@/pages/spaces/tree/Tree.module.css'
import { TreeBranch } from '@/pages/spaces/tree/TreeBranch'
import type { TreeRowProps } from '@/pages/spaces/tree/tree.types'
import { shiftOf } from '@/pages/spaces/tree/tree.utils'
import { useTreeContext } from '@/pages/spaces/tree/treeContext'

/**
 * Une page de l'arbre : le bouton qui déplie, la poignée de glisser, le titre en lien (la page courante est
 * marquée), les verrous de restriction et le menu d'actions. La ligne est à la fois tenue et cible de dépôt.
 */
export const TreeRow = ({ page, depth, siblings }: TreeRowProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const ctx = useTreeContext()
  const { access, expanded, currentId, drag } = ctx
  const open: boolean = expanded.has(page.id)
  const canEdit: boolean = ctx.space.permissions.includes('page.edit') && !access.archived
  const {
    attributes,
    listeners,
    setNodeRef: setDragRef,
    setActivatorNodeRef,
    isDragging,
  } = useDraggable({ id: page.id, disabled: !canEdit })
  const { setNodeRef: setDropRef } = useDroppable({ id: page.id, data: { type: 'row' } })
  const over: boolean = drag.overId === page.id

  const actions: ActionMenuItem[] = [
    ...(access.create
      ? [
          {
            key: 'child',
            label: t('tree.row.newChild'),
            onSelect: (): void => ctx.onNewChild(page.id),
          },
        ]
      : []),
    ...(canEdit
      ? [
          { key: 'move', label: t('tree.row.move'), onSelect: (): void => ctx.onMoveDialog(page) },
          ...(shiftOf(page, siblings, -1) !== null
            ? [
                {
                  key: 'up',
                  label: t('tree.row.up'),
                  onSelect: (): void => ctx.onShift(page, siblings, -1),
                },
              ]
            : []),
          ...(shiftOf(page, siblings, 1) !== null
            ? [
                {
                  key: 'down',
                  label: t('tree.row.down'),
                  onSelect: (): void => ctx.onShift(page, siblings, 1),
                },
              ]
            : []),
        ]
      : []),
  ]

  return (
    <li className={classes['item']}>
      <Box
        ref={(node: HTMLElement | null): void => {
          setDragRef(node)
          setDropRef(node)
        }}
        className={classes['row']}
        data-current={currentId === page.id ? '' : undefined}
        data-dragging={isDragging ? '' : undefined}
        data-drop={over ? drag.position : undefined}
        style={{ paddingLeft: `calc(var(--jl-s2) + ${depth} * var(--jl-s4))` }}
      >
        {page.hasChildren ? (
          <button
            type="button"
            className={classes['toggle']}
            aria-expanded={open}
            aria-label={t(open ? 'tree.row.collapse' : 'tree.row.expand', { title: page.title })}
            onClick={(): void => ctx.toggle(page.id)}
          >
            <Icon
              name="chevR"
              className={open ? classes['chevronOpen'] : undefined}
            />
          </button>
        ) : (
          <span className={classes['toggleSpacer']} />
        )}
        {canEdit && (
          <span
            ref={setActivatorNodeRef}
            className={classes['grip']}
            aria-hidden="true"
            {...listeners}
            {...attributes}
            tabIndex={-1}
          >
            <Icon name="grip" />
          </span>
        )}
        <Link
          to={ctx.pagePath(page.id)}
          className={classes['title']}
          aria-current={currentId === page.id ? 'page' : undefined}
        >
          {page.title}
        </Link>
        {page.viewRestricted && (
          <span
            className={classes['lock']}
            title={t('tree.row.viewRestricted')}
            role="img"
            aria-label={t('tree.row.viewRestricted')}
          >
            <Icon name="lock" />
          </span>
        )}
        {!page.viewRestricted && page.editRestricted && (
          <span
            className={classes['lock']}
            data-soft=""
            title={t('tree.row.editRestricted')}
            role="img"
            aria-label={t('tree.row.editRestricted')}
          >
            <Icon name="lock" />
          </span>
        )}
        {actions.length > 0 && (
          <span className={classes['menu']}>
            <ActionMenu
              label={t('tree.row.actions', { title: page.title })}
              items={actions}
            />
          </span>
        )}
      </Box>
      {open && page.hasChildren && (
        <TreeBranch
          parentId={page.id}
          depth={depth + 1}
        />
      )}
    </li>
  )
}
