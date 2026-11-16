// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import classes from '@/pages/admin/shared/Admin.module.css'
import type { TableSkeletonProps } from '@/pages/admin/shared/shared.types'
import { MOTION_CLASS } from '@/theme/motion'

/** Cadre de tableau en attente de ses données : même en-tête et mêmes lignes, annoncé comme un chargement. */
export const TableSkeleton = ({ rows = 5 }: TableSkeletonProps): ReactElement => {
  const { t } = useTranslation('admin')

  return (
    <Box
      className={`${classes['skeleton']} ${MOTION_CLASS.fade}`}
      role="status"
    >
      <span className="jl-sr-only">{t('common.loading')}</span>
      <Box
        className={classes['skeletonHead']}
        aria-hidden="true"
      />
      {Array.from({ length: rows }, (_row: unknown, index: number): ReactElement => (
        <Box
          key={index}
          className={classes['skeletonRow']}
          aria-hidden="true"
        >
          <Box className={classes['skeletonDot']} />
          <Box
            className={classes['skeletonBar']}
            style={{ width: `${40 - (index % 3) * 8}%` }}
          />
        </Box>
      ))}
    </Box>
  )
}
