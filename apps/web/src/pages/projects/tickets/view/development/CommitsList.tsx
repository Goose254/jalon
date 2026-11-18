// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { ExternalLink } from '@/components/ui/atoms/links/ExternalLink'
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import classes from '@/pages/projects/tickets/view/development/Development.module.css'
import type { DevelopmentCommitsProps } from '@/pages/projects/tickets/view/development/development.types'
import { shortSha } from '@/pages/projects/tickets/view/development/development.utils'
import type { DevelopmentCommit } from '@/types/gitlab/gitlab.types'
import { formatRelative } from '@/utils/date.utils'

/** Commits liés au ticket, les plus récents d'abord ; quand le serveur en tronque, le compte dit combien sont montrés. */
export const CommitsList = ({ commits, total }: DevelopmentCommitsProps): ReactElement => {
  const { t } = useTranslation('gitlab')

  return (
    <section aria-labelledby="dev-commits">
      <SectionTitle
        level={3}
        id="dev-commits"
      >
        {total > commits.length
          ? t('development.commits.truncated', { shown: commits.length, total })
          : t('development.commits.title', { count: commits.length })}
      </SectionTitle>
      <ul className={classes['list']}>
        {commits.map((commit: DevelopmentCommit): ReactElement => (
          <li
            key={`${commit.linkId}:${commit.sha}`}
            className={classes['item']}
          >
            <span className={classes['line']}>
              <ExternalLink
                href={commit.webUrl}
                mono
              >
                {shortSha(commit.sha)}
              </ExternalLink>
              <span className={classes['commitTitle']}>{commit.title}</span>
            </span>
            <span className={classes['meta']}>
              <span>{commit.authorName}</span>
              <time
                dateTime={commit.committedAt}
                className="jl-tabular"
              >
                {formatRelative(commit.committedAt)}
              </time>
              <span>{commit.repository}</span>
              {commit.branch !== null && <code>{commit.branch}</code>}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
