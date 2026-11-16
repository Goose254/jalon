// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Box } from '@mantine/core'

// -- Imports internes --
import classes from '@/components/ui/atoms/feedback/Feedback.module.css'
import type { BandedRuleProps } from '@/components/ui/atoms/types/feedback.types'

/** Règle rayée vermillon et encre : motif de la marque, sous un titre ou en séparateur. */
export const BandedRule = ({ variant = 'short' }: BandedRuleProps): ReactElement => {
  return (
    <Box
      component="span"
      className={variant === 'long' ? `${classes['rule']} ${classes['ruleLong']}` : classes['rule']}
      aria-hidden="true"
    />
  )
}
