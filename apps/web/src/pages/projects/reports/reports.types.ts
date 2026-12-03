// -- Imports bibliothèques --
import type { ReportMetric } from '@jalon/shared'

// -- Imports internes --
import type { ReportsIndex } from '@/types/overview/reports.types'

/** Propriétés d'un rapport : le projet et ce qu'il permet de mesurer. */
export type ReportProps = {
  projectId: string
  index: ReportsIndex
}

/** Propriétés du sélecteur de période. */
export type RangeFieldsProps = {
  from: string
  to: string
  onChange: (range: { from: string; to: string }) => void
  invalid: boolean
}

/** Propriétés du sélecteur de mesure. */
export type MetricFilterProps = {
  value: ReportMetric
  onChange: (metric: ReportMetric) => void
}

/** Propriétés de l'état d'un rapport (chargement, échec, absence de données). */
export type ReportStateProps = {
  loading: boolean
  failed: boolean
  onRetry: () => void
}
