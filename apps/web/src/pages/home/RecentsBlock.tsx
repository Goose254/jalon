// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { Card } from '@/components/ui/molecules/cards/Card'
import classes from '@/pages/home/Home.module.css'
import type { RecentsBlockProps } from '@/pages/home/home.types'
import { spacePagePath, ticketPath } from '@/router/constants'
import type { HomeRecent } from '@/types/overview/home.types'
import { formatRelative } from '@/utils/date.utils'

/** Les tickets et pages ouverts récemment : une cible devenue illisible n'y figure plus, sans trace. */
export const RecentsBlock = ({ recents }: RecentsBlockProps): ReactElement => {
  const { t } = useTranslation('overview')

  return (
    <Card title={t('home.recents.title')}>
      <Box className={classes['body']}>
        {recents.length === 0 ? (
          <Box className={classes['help']}>
            <p className={classes['empty']}>{t('home.recents.empty')}</p>
            <p className={classes['note']}>{t('home.recents.emptyHint')}</p>
          </Box>
        ) : (
          <ul className={classes['list']}>
            {recents.map((recent: HomeRecent): ReactElement => (
              <li
                key={`${recent.kind}-${recent.id}`}
                className={classes['item']}
              >
                <span className={classes['key']}>
                  {recent.kind === 'issue' ? recent.key : recent.spaceKey}
                </span>
                <Link
                  className={classes['title']}
                  to={
                    recent.kind === 'issue'
                      ? ticketPath(recent.projectId, recent.number)
                      : spacePagePath(recent.spaceKey, recent.id)
                  }
                >
                  {recent.title}
                </Link>
                <span className={classes['meta']}>{formatRelative(recent.viewedAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </Box>
    </Card>
  )
}
