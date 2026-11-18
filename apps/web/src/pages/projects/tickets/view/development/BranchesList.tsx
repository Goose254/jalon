// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { ExternalLink } from '@/components/ui/atoms/links/ExternalLink'
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import classes from '@/pages/projects/tickets/view/development/Development.module.css'
import { PipelineBadge } from '@/pages/projects/tickets/view/development/PipelineBadge'
import type { DevelopmentBranchesProps } from '@/pages/projects/tickets/view/development/development.types'
import type { DevelopmentBranch } from '@/types/gitlab/gitlab.types'

/** Branches liées au ticket : une branche supprimée est barrée, sa pastille le dit aussi. */
export const BranchesList = ({ branches }: DevelopmentBranchesProps): ReactElement => {
  const { t } = useTranslation('gitlab')

  return (
    <section aria-labelledby="dev-branches">
      <SectionTitle
        level={3}
        id="dev-branches"
      >
        {t('development.branches.title', { count: branches.length })}
      </SectionTitle>
      <ul className={classes['list']}>
        {branches.map((branch: DevelopmentBranch): ReactElement => (
          <li
            key={`${branch.linkId}:${branch.name}`}
            className={classes['item']}
          >
            <span className={classes['line']}>
              <ExternalLink
                href={branch.webUrl}
                mono
                struck={branch.deleted}
              >
                {branch.name}
              </ExternalLink>
              {branch.deleted && (
                <StatusBadge tone="neutral">{t('development.branches.deleted')}</StatusBadge>
              )}
              {branch.pipeline !== null && <PipelineBadge pipeline={branch.pipeline} />}
            </span>
            <span className={classes['meta']}>
              <span>{branch.repository}</span>
              {branch.lastPushCommits !== null && (
                <span>{t('development.branches.lastPush', { count: branch.lastPushCommits })}</span>
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
