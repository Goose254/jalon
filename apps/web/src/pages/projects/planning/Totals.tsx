// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import type { TotalsProps } from '@/pages/projects/planning/planning.types'

/** Nombre de tickets et de points, accordés au pluriel : « 1 ticket, 3 points ». */
export const Totals = ({ tickets, points }: TotalsProps): ReactElement => {
  const { t } = useTranslation('planning')

  return (
    <span>{`${t('counts.tickets', { count: tickets })}, ${t('counts.points', { count: points })}`}</span>
  )
}
