// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { Card } from '@/components/ui/molecules/cards/Card'
import classes from '@/pages/home/Home.module.css'
import type { PagesBlockProps } from '@/pages/home/home.types'
import { ROUTES, spacePagePath } from '@/router/constants'
import type { HomePage, HomeStarred } from '@/types/overview/home.types'
import { formatRelative } from '@/utils/date.utils'

/** Les pages que la personne a modifiées en dernier, et celles qu'elle a mises en favori. */
export const PagesBlock = ({ edited, starred }: PagesBlockProps): ReactElement => {
  const { t } = useTranslation('overview')

  return (
    <Card title={t('home.pages.title')}>
      <Box className={classes['body']}>
        {edited.length === 0 && starred.length === 0 ? (
          <Box className={classes['help']}>
            <p className={classes['empty']}>{t('home.pages.empty')}</p>
            <p className={classes['note']}>{t('home.pages.emptyHint')}</p>
            <Link to={ROUTES.spaces}>{t('home.pages.browse')}</Link>
          </Box>
        ) : (
          <>
            {edited.length > 0 && (
              <Box className={classes['group']}>
                <h3 className={classes['groupHead']}>{t('home.pages.edited')}</h3>
                <ul className={classes['list']}>
                  {edited.map((page: HomePage): ReactElement => (
                    <li
                      key={page.id}
                      className={classes['item']}
                    >
                      <span className={classes['key']}>{page.spaceKey}</span>
                      <Link
                        className={classes['title']}
                        to={spacePagePath(page.spaceKey, page.id)}
                      >
                        {page.title}
                      </Link>
                      <span className={classes['meta']}>{formatRelative(page.updatedAt)}</span>
                    </li>
                  ))}
                </ul>
              </Box>
            )}
            {starred.length > 0 && (
              <Box className={classes['group']}>
                <h3 className={classes['groupHead']}>{t('home.pages.starred')}</h3>
                <ul className={classes['list']}>
                  {starred.map((page: HomeStarred): ReactElement => (
                    <li
                      key={page.id}
                      className={classes['item']}
                    >
                      <span className={classes['key']}>{page.spaceKey}</span>
                      <Link
                        className={classes['title']}
                        to={spacePagePath(page.spaceKey, page.id)}
                      >
                        {page.title}
                      </Link>
                      <span />
                    </li>
                  ))}
                </ul>
              </Box>
            )}
          </>
        )}
      </Box>
    </Card>
  )
}
