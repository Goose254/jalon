// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useDraggable, useDroppable } from '@dnd-kit/core'
import { Box } from '@mantine/core'

// -- Imports internes --
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { PageIcon } from '@/components/ui/atoms/icons/PageIcon'
import { ActionMenu } from '@/components/ui/molecules/menus/ActionMenu'
import type { ActionMenuItem } from '@/components/ui/molecules/types/menu.types'
import classes from '@/pages/spaces/tree/Tree.module.css'
import { TreeBranch } from '@/pages/spaces/tree/TreeBranch'
import type { TreeRowProps } from '@/pages/spaces/tree/tree.types'
import { shiftOf } from '@/pages/spaces/tree/tree.utils'
import { useTreeContext } from '@/pages/spaces/tree/treeContext'

/**
 * Une page ou un dossier de l'arbre : le bouton qui déplie, l'icône, le titre en lien (la
 * page courante est marquée), les verrous de restriction et le menu d'actions. La ligne est à la fois tenue et cible
 * de dépôt ; c'est un élément d'arbre dont le lien porte le focus (un seul à la fois, les flèches circulent).
 */
export const TreeRow = ({ page, depth, siblings }: TreeRowProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const ctx = useTreeContext()
  const { access, expanded, currentId, drag } = ctx
  const open: boolean = expanded.has(page.id)
  const canEdit: boolean = ctx.space.permissions.includes('page.edit') && !access.archived
  const {
    listeners,
    setNodeRef: setDragRef,
    isDragging,
  } = useDraggable({ id: page.id, disabled: !canEdit })
  const { setNodeRef: setDropRef } = useDroppable({ id: page.id, data: { type: 'row' } })
  const over: boolean = drag.overId === page.id
  const refused: boolean = drag.refusedId === page.id

  const actions: ActionMenuItem[] = [
    ...(access.create
      ? [
          {
            key: 'child',
            label: t(page.kind === 'folder' ? 'tree.row.newInFolder' : 'tree.row.newChild'),
            onSelect: (): void => ctx.onNewChild(page.id, 'page'),
          },
          {
            key: 'folder',
            label: t('tree.row.newFolder'),
            onSelect: (): void => ctx.onNewChild(page.id, 'folder'),
          },
          {
            key: 'import',
            label: t('tree.row.importHere'),
            onSelect: (): void => ctx.onImport(page),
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
    <li
      className={classes['item']}
      role="treeitem"
      aria-level={depth + 1}
      aria-expanded={page.hasChildren ? open : undefined}
      aria-selected={currentId === page.id}
    >
      <Box
        ref={(node: HTMLElement | null): void => {
          setDragRef(node)
          setDropRef(node)
        }}
        className={classes['row']}
        {...(canEdit ? listeners : {})}
        data-current={currentId === page.id ? '' : undefined}
        data-dragging={isDragging ? '' : undefined}
        data-drop={over ? drag.position : refused ? 'refused' : undefined}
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
        <Link
          to={ctx.pagePath(page.id)}
          className={classes['title']}
          aria-current={currentId === page.id ? 'page' : undefined}
          tabIndex={ctx.entryId === page.id ? 0 : -1}
          data-tree-link=""
          draggable={false}
          onFocus={(): void => ctx.setRoving(page.id)}
        >
          <PageIcon
            kind={page.kind}
            icon={page.icon}
            color={page.iconColor}
            open={open}
            className={classes['pageIcon']}
          />
          <span className={classes['titleText']}>{page.title}</span>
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
              size="sm"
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
