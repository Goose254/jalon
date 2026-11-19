// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { Link } from 'react-router'

// -- Imports internes --
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { PageIcon } from '@/components/ui/atoms/icons/PageIcon'
import type { PinnedGroupProps } from '@/pages/spaces/sidebar/sidebar.types'
import classes from '@/pages/spaces/tree/Tree.module.css'
import type { ReferenceItem } from '@/types/spaces/spaces.types'

/** Groupe de raccourcis (favoris, récentes) : un titre qui replie la liste, puis des liens de page avec leur icône. */
export const PinnedGroup = ({
  title,
  items,
  pagePath,
  currentId,
  initiallyOpen,
}: PinnedGroupProps): ReactElement | null => {
  const [open, setOpen] = useState<boolean>(initiallyOpen)
  const pages: ReferenceItem[] = items.filter(
    (item: ReferenceItem): boolean => item.kind === 'page',
  )
  if (pages.length === 0) {
    return null
  }

  return (
    <section className={classes['pinned']}>
      <button
        type="button"
        className={classes['pinnedToggle']}
        aria-expanded={open}
        onClick={(): void => setOpen((current: boolean): boolean => !current)}
      >
        <Icon
          name="chevR"
          className={open ? classes['chevronOpen'] : undefined}
        />
        {title}
      </button>
      {open && (
        <ul className={classes['list']}>
          {pages.map((item: ReferenceItem): ReactElement | null =>
            item.kind === 'page' ? (
              <li
                key={item.id}
                className={classes['item']}
              >
                <Link
                  to={pagePath(item.id)}
                  className={classes['resultLink']}
                  aria-current={currentId === item.id ? 'page' : undefined}
                >
                  <PageIcon
                    kind={item.pageKind}
                    icon={item.icon}
                    color={item.iconColor}
                    className={classes['pageIcon']}
                  />
                  <span className={classes['titleText']}>{item.title}</span>
                </Link>
              </li>
            ) : null,
          )}
        </ul>
      )}
    </section>
  )
}
