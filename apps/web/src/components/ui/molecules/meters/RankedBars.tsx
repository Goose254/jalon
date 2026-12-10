// -- Imports bibliothèques --
import type { ReactElement } from 'react'

// -- Imports internes --
import classes from '@/components/ui/molecules/meters/Meters.module.css'
import { barPercent } from '@/components/ui/molecules/meters/meters.utils'
import type { RankedBarItem, RankedBarsProps } from '@/components/ui/molecules/types/meter.types'

/** Classement : une ligne par élément, sa valeur écrite et une barre décorative rapportée à la plus grande. */
export const RankedBars = ({ label, items }: RankedBarsProps): ReactElement => {
  const max: number = Math.max(0, ...items.map((item: RankedBarItem): number => item.value))

  return (
    <ol
      className={classes['ranked']}
      aria-label={label}
    >
      {items.map((item: RankedBarItem): ReactElement => (
        <li
          key={item.key}
          className={classes['rankedItem']}
        >
          <span className={classes['rankedLabel']}>{item.label}</span>
          <span className={classes['rankedValue']}>{item.valueText}</span>
          <span
            className={classes['rankedTrack']}
            aria-hidden="true"
          >
            <span
              className={classes['rankedFill']}
              style={{ width: `${barPercent(item.value, max)}%` }}
            />
          </span>
        </li>
      ))}
    </ol>
  )
}
