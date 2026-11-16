// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SegmentedFilter } from '@/components/ui/molecules/navigation/SegmentedFilter'
import type { SegmentedFilterOption } from '@/components/ui/molecules/types/navigation.types'
import { AUDIT_CATEGORIES, AUDIT_PERIODS } from '@/pages/admin/audit/audit.constants'
import type { AuditToolbarProps } from '@/pages/admin/audit/audit.types'
import classes from '@/pages/admin/shared/Admin.module.css'
import type { AuditCategory, AuditPeriod } from '@/types/admin/audit.types'

/** Filtres du journal : catégorie d'action à gauche, période à droite. */
export const AuditToolbar = ({
  filters,
  onCategoryChange,
  onPeriodChange,
}: AuditToolbarProps): ReactElement => {
  const { t } = useTranslation('admin')

  const categories: SegmentedFilterOption[] = AUDIT_CATEGORIES.map(
    (category: AuditCategory | 'all'): SegmentedFilterOption => ({
      value: category,
      label: t(`audit.category.${category}`),
    }),
  )
  const periods: SegmentedFilterOption[] = AUDIT_PERIODS.map(
    (period: AuditPeriod): SegmentedFilterOption => ({
      value: period,
      label: t(`audit.period.${period}`),
    }),
  )

  return (
    <Box className={classes['toolbar']}>
      <SegmentedFilter
        options={categories}
        value={filters.category}
        onChange={(value: string): void => onCategoryChange(value as AuditCategory | 'all')}
        label={t('audit.category.label')}
      />
      <Box className={classes['grow']} />
      <SegmentedFilter
        options={periods}
        value={filters.period}
        onChange={(value: string): void => onPeriodChange(value as AuditPeriod)}
        label={t('audit.period.label')}
      />
    </Box>
  )
}
