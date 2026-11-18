// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { ExternalLink } from '@/components/ui/atoms/links/ExternalLink'
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import classes from '@/pages/projects/tickets/view/development/Development.module.css'
import type { DevelopmentReleasesProps } from '@/pages/projects/tickets/view/development/development.types'
import type { DevelopmentRelease } from '@/types/gitlab/gitlab.types'
import { formatRelative } from '@/utils/date.utils'

/** Releases GitLab liées au ticket : le nom, l'étiquette et la date de publication quand elle est connue. */
export const ReleasesList = ({ releases }: DevelopmentReleasesProps): ReactElement => {
  const { t } = useTranslation('gitlab')

  return (
    <section aria-labelledby="dev-releases">
      <SectionTitle
        level={3}
        id="dev-releases"
      >
        {t('development.releases.title', { count: releases.length })}
      </SectionTitle>
      <ul className={classes['list']}>
        {releases.map((release: DevelopmentRelease): ReactElement => (
          <li
            key={`${release.linkId}:${release.tag}`}
            className={classes['item']}
          >
            <span className={classes['line']}>
              <ExternalLink href={release.webUrl}>{release.name}</ExternalLink>
              <span className={classes['ref']}>{release.tag}</span>
            </span>
            <span className={classes['meta']}>
              <span>{release.repository}</span>
              {release.releasedAt !== null && (
                <time
                  dateTime={release.releasedAt}
                  className="jl-tabular"
                >
                  {formatRelative(release.releasedAt)}
                </time>
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
