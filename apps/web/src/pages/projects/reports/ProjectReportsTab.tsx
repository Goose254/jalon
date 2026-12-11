// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { SegmentedFilter } from '@/components/ui/molecules/navigation/SegmentedFilter'
import type { SegmentedFilterOption } from '@/components/ui/molecules/types/navigation.types'
import { useReportsIndexQuery } from '@/hooks/overview/useReportQueries'
import { useProjectContext } from '@/pages/projects/project/useProjectContext'
import { BurndownReport } from '@/pages/projects/reports/BurndownReport'
import { CumulativeFlowReport } from '@/pages/projects/reports/CumulativeFlowReport'
import { CycleTimeReport } from '@/pages/projects/reports/CycleTimeReport'
import { ReportState } from '@/pages/projects/reports/ReportState'
import classes from '@/pages/projects/reports/Reports.module.css'
import { TimeReport } from '@/pages/projects/reports/TimeReport'
import { VelocityReport } from '@/pages/projects/reports/VelocityReport'
import { VersionProgressReport } from '@/pages/projects/reports/VersionProgressReport'
import { REPORT_VIEWS, type ReportView } from '@/pages/projects/reports/reports.utils'

/** Paramètre d'adresse qui porte le rapport affiché. */
const VIEW_PARAM: string = 'rapport'

/**
 * Onglet « Rapports » : burndown, vélocité, flux cumulé, durée de traitement, avancement d'une version et, pour un
 * projet qui le suit, temps saisi ; chacun lu en une requête bornée. Le rapport choisi vit dans l'adresse ; le premier
 * est celui par défaut.
 */
export const ProjectReportsTab = (): ReactElement => {
  const { t } = useTranslation('overview')
  const { project } = useProjectContext()
  const [params, setParams] = useSearchParams()
  const index = useReportsIndexQuery(project.id)
  const requested: string | null = params.get(VIEW_PARAM)
  const views: ReportView[] = REPORT_VIEWS.filter(
    (value: ReportView): boolean => value !== 'time' || project.timeTrackingEnabled,
  )
  const view: ReportView =
    views.find((value: ReportView): boolean => value === requested) ?? 'burndown'

  if (index.data === undefined) {
    return (
      <ReportState
        loading={index.isPending}
        failed={index.isError}
        onRetry={(): void => void index.refetch()}
      />
    )
  }
  if (!index.data.available) {
    return (
      <EmptyState
        title={t('reports.none.title')}
        description={t('reports.none.description')}
      />
    )
  }
  const props = { projectId: project.id, index: index.data }

  return (
    <Box className={classes['stack']}>
      <SegmentedFilter
        label={t('reports.choose')}
        value={view}
        options={views.map((value: ReportView): SegmentedFilterOption => ({
          value,
          label: t(`reports.views.${value}`),
        }))}
        onChange={(next: string): void => {
          const updated: URLSearchParams = new URLSearchParams(params)
          updated.set(VIEW_PARAM, next)
          setParams(updated, { replace: true })
        }}
      />
      {view === 'burndown' && <BurndownReport {...props} />}
      {view === 'velocity' && <VelocityReport {...props} />}
      {view === 'flow' && <CumulativeFlowReport {...props} />}
      {view === 'cycle' && <CycleTimeReport {...props} />}
      {view === 'version' && <VersionProgressReport {...props} />}
      {view === 'time' && <TimeReport project={project} />}
    </Box>
  )
}
