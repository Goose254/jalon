// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import classes from '@/pages/spaces/tree/Tree.module.css'
import { TreeRow } from '@/pages/spaces/tree/TreeRow'
import type { TreeBranchProps } from '@/pages/spaces/tree/tree.types'
import { useTreeContext } from '@/pages/spaces/tree/treeContext'
import { useChildren, type Children } from '@/pages/spaces/tree/usePageTreeData'
import type { PageChild } from '@/types/spaces/spaces.types'

/** Les enfants d'un parent (la racine quand `parentId` est nul), chacun avec ses propres enfants s'il est déplié. */
export const TreeBranch = ({ parentId, depth }: TreeBranchProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const ctx = useTreeContext()
  const children: Children = useChildren(ctx.data, ctx.space.id, parentId)

  return (
    <ul
      className={classes['list']}
      role={depth === 0 ? undefined : 'group'}
    >
      {children.isPending && (
        <li className={classes['hint']}>
          <LoadingState
            variant="inline"
            label={t('tree.loading')}
          />
        </li>
      )}
      {children.isError && <li className={classes['hint']}>{t('tree.childrenFailed')}</li>}
      {children.entries.map((page: PageChild): ReactElement => (
        <TreeRow
          key={page.id}
          page={page}
          depth={depth}
          siblings={children.entries}
        />
      ))}
    </ul>
  )
}
