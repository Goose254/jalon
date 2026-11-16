// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Box } from '@mantine/core'

// -- Imports internes --
import classes from '@/components/ui/molecules/security/Security.module.css'
import type { PasswordStrengthMeterProps } from '@/components/ui/molecules/types/security.types'

const BAR_COUNT: number = 4

/** Jauge de force d'un mot de passe : quatre barres qui se remplissent, et une phrase qui dit le niveau. */
export const PasswordStrengthMeter = ({
  level,
  label,
  meterLabel,
}: PasswordStrengthMeterProps): ReactElement => {
  return (
    <Box className={classes['meterWrap']}>
      <Box
        className={classes['meter']}
        role="meter"
        aria-label={meterLabel}
        aria-valuemin={0}
        aria-valuemax={BAR_COUNT}
        aria-valuenow={level}
        aria-valuetext={label}
        data-level={level}
      >
        {Array.from({ length: BAR_COUNT }, (_: unknown, index: number): ReactElement => (
          <i
            key={index}
            className={classes['bar']}
          />
        ))}
      </Box>
      <p
        className={classes['meterLabel']}
        aria-live="polite"
      >
        {label}
      </p>
    </Box>
  )
}
