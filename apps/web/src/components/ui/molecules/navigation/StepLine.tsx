// -- Imports bibliothèques --
import type { ReactElement } from 'react'

// -- Imports internes --
import { Icon } from '@/components/ui/atoms/icons/Icon'
import classes from '@/components/ui/molecules/navigation/Navigation.module.css'
import type { StepLineItem, StepLineProps } from '@/components/ui/molecules/types/navigation.types'
import { MOTION_CLASS } from '@/theme/motion'

/** Ligne de progression verticale pour fond sombre : les étapes passées sont pleines, l'étape en cours est annoncée. */
export const StepLine = ({ steps, current }: StepLineProps): ReactElement => {
  return (
    <ol className={classes['steps']}>
      {steps.map((step: StepLineItem, index: number): ReactElement => {
        const rank: number = index + 1
        const status: string | undefined =
          rank < current ? classes['done'] : rank === current ? classes['now'] : undefined

        return (
          <li
            key={step.title}
            className={[classes['step'], status].filter(Boolean).join(' ')}
            aria-current={rank === current ? 'step' : undefined}
          >
            <span className={classes['dot']}>{rank < current && <Icon name="check" />}</span>
            <span>
              {step.title}
              {step.description && (
                <small className={classes['stepDescription']}>{step.description}</small>
              )}
            </span>
            <i
              className={
                rank <= current ? `${classes['line']} ${MOTION_CLASS.fillY}` : classes['line']
              }
            />
          </li>
        )
      })}
    </ol>
  )
}
