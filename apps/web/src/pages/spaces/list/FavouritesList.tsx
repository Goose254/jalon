// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { PageIcon } from '@/components/ui/atoms/icons/PageIcon'
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { useFavouritesQuery } from '@/hooks/spaces/usePageQueries'
import classes from '@/pages/spaces/shared/Spaces.module.css'
import { spacePagePath } from '@/router/constants'
import type { ReferenceItem } from '@/types/spaces/spaces.types'

/** Les pages et les dossiers mis en favori, au-dessus de la liste des espaces ; rien quand il n'y en a pas. */
export const FavouritesList = (): ReactElement | null => {
  const { t } = useTranslation('spaces')
  const pages: ReferenceItem[] = (useFavouritesQuery().data ?? []).filter(
    (item: ReferenceItem): boolean => item.kind === 'page',
  )
  if (pages.length === 0) {
    return null
  }

  return (
    <Box className={classes['favourites']}>
      <SectionTitle level={2}>{t('list.favourites')}</SectionTitle>
      <ul className={classes['favouriteList']}>
        {pages.map((item: ReferenceItem): ReactElement | null =>
          item.kind === 'page' ? (
            <li key={item.id}>
              <Link
                to={spacePagePath(item.spaceKey, item.id)}
                className={classes['favouriteLink']}
              >
                <PageIcon
                  kind={item.pageKind}
                  icon={item.icon}
                  color={item.iconColor}
                />
                {item.title}
                <span className={classes['favouriteSpace']}>{item.spaceKey}</span>
              </Link>
            </li>
          ) : null,
        )}
      </ul>
    </Box>
  )
}
