// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, type NavigateFunction } from 'react-router'

// -- Imports internes --
import { PageIcon } from '@/components/ui/atoms/icons/PageIcon'
import { ActionMenu } from '@/components/ui/molecules/menus/ActionMenu'
import type { ActionMenuItem } from '@/components/ui/molecules/types/menu.types'
import classes from '@/pages/spaces/page/Page.module.css'
import type { PageSlimPathProps } from '@/pages/spaces/page/page.types'
import type { PageAncestor } from '@/types/spaces/spaces.types'

/**
 * Chemin d'une page dans la barre fine : l'espace, puis chaque ancêtre avec son icône. Un nom trop long se coupe par
 * des points de suspension et se lit en entier au survol ; les ancêtres proches gardent leur place avant les lointains.
 * Dans une barre étroite, les ancêtres intermédiaires passent dans une entrée « ... » qui les liste.
 */
export const PageSlimPath = ({
  space,
  page,
  pagePath,
  rootPath,
}: PageSlimPathProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const navigate: NavigateFunction = useNavigate()
  const middle: readonly PageAncestor[] = page.ancestors.slice(0, -1)

  return (
    <nav
      aria-label={t('page.path.label')}
      className={classes['slimPath']}
    >
      <ol>
        <li>
          <Link
            to={rootPath}
            title={space.name}
            className={classes['slimCrumb']}
          >
            <span className={classes['crumbLabel']}>{space.name}</span>
          </Link>
        </li>
        {middle.length > 0 && (
          <li className={classes['crumbMore']}>
            <ActionMenu
              size="sm"
              label={t('page.path.more')}
              items={middle.map((ancestor: PageAncestor): ActionMenuItem => ({
                key: ancestor.id,
                label: ancestor.title,
                onSelect: (): void => void navigate(pagePath(ancestor.id)),
              }))}
            />
          </li>
        )}
        {page.ancestors.map((ancestor: PageAncestor, index: number): ReactElement => (
          <li
            key={ancestor.id}
            className={index < middle.length ? classes['crumbMiddle'] : undefined}
          >
            <Link
              to={pagePath(ancestor.id)}
              title={ancestor.title}
              className={classes['slimCrumb']}
            >
              <PageIcon
                kind={ancestor.kind}
                icon={ancestor.icon}
                color={ancestor.iconColor}
                className={classes['crumbIcon']}
              />
              <span className={classes['crumbLabel']}>{ancestor.title}</span>
            </Link>
          </li>
        ))}
      </ol>
    </nav>
  )
}
