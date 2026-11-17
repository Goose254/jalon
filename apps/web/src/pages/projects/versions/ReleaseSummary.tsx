// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { useVersionSummaryQuery } from '@/hooks/releases/useReleaseQueries'
import { StatusPill } from '@/pages/projects/tickets/shared/StatusPill'
import { formatPoints } from '@/pages/projects/tickets/shared/points.utils'
import classes from '@/pages/projects/versions/Versions.module.css'
import type { ReleaseSummaryProps } from '@/pages/projects/versions/versions.types'
import { unfinishedOf } from '@/pages/projects/versions/versions.utils'
import type { SummaryGroup, SummaryIssue } from '@/types/releases/releases.types'

/** Nombre de tickets non terminés nommés dans la boîte ; le reste est compté. */
const LISTED_MAX: number = 6

/** Ce que la version contient au moment de la publier : le terminé, le non terminé, et les tickets non terminés nommés. */
export const ReleaseSummary = ({
  projectId,
  version,
  listed,
}: ReleaseSummaryProps): ReactElement => {
  const { t } = useTranslation('releases')
  const summary = useVersionSummaryQuery(projectId, version.id, listed)
  const { totals } = version
  const unfinished = unfinishedOf(totals)
  const count = (issues: number, points: number): { issues: string; points: string } => ({
    issues: t('versions.release.issues', { count: issues }),
    points: t('versions.release.points', { count: points, value: formatPoints(points) }),
  })
  const open: SummaryIssue[] = (summary.data?.groups ?? [])
    .flatMap((group: SummaryGroup): SummaryIssue[] => group.issues)
    .filter((issue: SummaryIssue): boolean => issue.status.category !== 'done')

  if (totals.issues === 0) {
    return <p className={classes['note']}>{t('versions.release.empty')}</p>
  }

  return (
    <Box className={classes['summary']}>
      <SectionTitle level={3}>{t('versions.release.summary')}</SectionTitle>
      <ul className={classes['summaryList']}>
        <li>{t('versions.release.finished', count(totals.doneIssues, totals.donePoints))}</li>
        <li>{t('versions.release.unfinished', count(unfinished.issues, unfinished.points))}</li>
      </ul>
      {unfinished.issues === 0 && (
        <p className={classes['note']}>{t('versions.release.allDone')}</p>
      )}
      {unfinished.issues > 0 && open.length > 0 && (
        <>
          <SectionTitle level={4}>{t('versions.release.unfinishedList')}</SectionTitle>
          <ul className={classes['openList']}>
            {open.slice(0, LISTED_MAX).map((issue: SummaryIssue): ReactElement => (
              <li key={issue.id}>
                <span className={classes['key']}>{issue.key}</span>
                <span className={classes['openTitle']}>{issue.title}</span>
                <StatusPill status={issue.status} />
              </li>
            ))}
          </ul>
          {open.length > LISTED_MAX && (
            <p className={classes['note']}>
              {t('versions.release.more', { count: open.length - LISTED_MAX })}
            </p>
          )}
        </>
      )}
    </Box>
  )
}
