// -- Imports bibliothèques --
import type { ReactElement } from 'react'

// -- Imports internes --
import classes from '@/components/ui/atoms/feedback/StatTile.module.css'
import type { StatTileProps } from '@/components/ui/atoms/types/statTile.types'

/** Tuile de chiffre : un libellé, le chiffre en grand, une précision. Le sens passe par le texte, le ton n'en est que l'appui. */
export const StatTile = ({ label, value, hint, tone }: StatTileProps): ReactElement => (
  <dl className={classes['tile']}>
    <dt className={classes['label']}>{label}</dt>
    <dd
      className={classes['value']}
      data-tone={tone}
    >
      {value}
    </dd>
    {hint !== undefined && <dd className={classes['hint']}>{hint}</dd>}
  </dl>
)
