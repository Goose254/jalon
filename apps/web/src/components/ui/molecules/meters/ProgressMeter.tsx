// -- Imports bibliothèques --
import type { ReactElement } from 'react'

// -- Imports internes --
import classes from '@/components/ui/molecules/meters/Meters.module.css'
import { barPercent } from '@/components/ui/molecules/meters/meters.utils'
import type { ProgressMeterProps } from '@/components/ui/molecules/types/meter.types'

/**
 * Barre de progression décorative : la part de `value` dans `max`, pleine au-delà. Le texte équivalent (la valeur, le
 * dépassement) est écrit à côté par l'appelant ; la barre est cachée aux lecteurs d'écran.
 */
export const ProgressMeter = ({ value, max, tone = 'info' }: ProgressMeterProps): ReactElement => {
  return (
    <span
      className={classes['progress']}
      data-tone={tone}
      aria-hidden="true"
    >
      <span
        className={classes['progressFill']}
        style={{ width: `${barPercent(value, max)}%` }}
      />
    </span>
  )
}
