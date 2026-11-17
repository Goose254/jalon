// -- Imports bibliothèques --
import type { ReactElement } from 'react'

// -- Imports internes --
import classes from '@/pages/projects/releases/shared/Releases.module.css'
import { percentOf } from '@/pages/projects/releases/shared/releases.utils'
import type { ProgressBarProps } from '@/pages/projects/releases/shared/shared.types'

/** Barre d'avancement : jamais seule, les chiffres et les mots l'accompagnent ; elle porte son nom pour les lecteurs d'écran. */
export const ProgressBar = ({ done, total, label }: ProgressBarProps): ReactElement => (
  <span
    className={classes['bar']}
    role="progressbar"
    aria-label={label}
    aria-valuemin={0}
    aria-valuemax={Math.max(total, 0)}
    aria-valuenow={Math.min(done, Math.max(total, 0))}
  >
    <span
      className={classes['barFill']}
      style={{ width: `${percentOf(done, total)}%` }}
    />
  </span>
)
