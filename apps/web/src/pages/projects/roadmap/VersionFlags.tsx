// -- Imports bibliothèques --
import type { CSSProperties, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import classes from '@/pages/projects/roadmap/Roadmap.module.css'
import type { VersionFlag, VersionFlagsProps } from '@/pages/projects/roadmap/roadmap.types'
import { versionPath } from '@/router/constants'
import { formatCalendarDate } from '@/utils/calendarDate.utils'

/** Rangée des versions : un repère à la date de sortie de chacune, son nom à côté ; les noms trop proches passent sur une rangée de plus. */
export const VersionFlags = ({ projectId, flags, lanes }: VersionFlagsProps): ReactElement => {
  const { t } = useTranslation('releases')

  return (
    <Box className={classes['row']}>
      <Box className={`${classes['label']} ${classes['flagLabel']}`}>
        {t('roadmap.versionsRow')}
      </Box>
      <Box
        className={classes['flags']}
        style={{ '--jl-lanes': lanes } as CSSProperties}
      >
        {flags.length === 0 && (
          <span className={classes['flagNone']}>{t('roadmap.noVersions')}</span>
        )}
        {flags.map((flag: VersionFlag): ReactElement => (
          <Link
            key={flag.version.id}
            to={versionPath(projectId, flag.version.id)}
            className={classes['flag']}
            data-state={flag.version.state}
            style={{ '--jl-x': flag.x, '--jl-lane': flag.lane } as CSSProperties}
            aria-label={t('roadmap.versionFlag', {
              name: flag.version.name,
              date: formatCalendarDate(flag.version.releaseDate ?? ''),
            })}
          >
            {flag.version.name}
          </Link>
        ))}
      </Box>
    </Box>
  )
}
