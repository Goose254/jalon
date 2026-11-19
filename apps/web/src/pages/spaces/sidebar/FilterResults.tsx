// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

// -- Imports internes --
import { PageIcon } from '@/components/ui/atoms/icons/PageIcon'
import { foldText } from '@/pages/spaces/sidebar/foldText.utils'
import type { FilterResultsProps } from '@/pages/spaces/sidebar/sidebar.types'
import classes from '@/pages/spaces/tree/Tree.module.css'
import type { PageNode } from '@/types/spaces/spaces.types'

/** Nombre maximal de lignes montrées pour un filtre. */
const RESULTS_MAX: number = 50

/** Les pages dont le titre contient la saisie, avec le nom de leur parent pour les situer. */
export const FilterResults = ({
  nodes,
  byId,
  query,
  pagePath,
  currentId,
}: FilterResultsProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const needle: string = foldText(query.trim())
  const matches: PageNode[] = nodes
    .filter((node: PageNode): boolean => foldText(node.title).includes(needle))
    .slice(0, RESULTS_MAX)

  if (matches.length === 0) {
    return <p className={classes['hint']}>{t('sidebar.filter.none')}</p>
  }

  return (
    <ul
      className={classes['list']}
      aria-label={t('sidebar.filter.results')}
    >
      {matches.map((node: PageNode): ReactElement => {
        const parent: PageNode | undefined =
          node.parentId === null ? undefined : byId.get(node.parentId)

        return (
          <li
            key={node.id}
            className={classes['item']}
          >
            <Link
              to={pagePath(node.id)}
              className={classes['resultLink']}
              aria-current={currentId === node.id ? 'page' : undefined}
            >
              <PageIcon
                kind={node.kind}
                icon={node.icon}
                color={node.iconColor}
                className={classes['pageIcon']}
              />
              <span className={classes['titleText']}>{node.title}</span>
              {parent !== undefined && (
                <span className={classes['resultParent']}>{parent.title}</span>
              )}
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
