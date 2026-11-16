// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Button } from '@mantine/core'

// -- Imports internes --
import classes from '@/components/ui/atoms/buttons/Buttons.module.css'
import type { DangerButtonProps } from '@/components/ui/atoms/types/button.types'

/** Action destructive : cernée en cramoisi pour déclencher, pleine pour confirmer (`solid`). */
export const DangerButton = ({ solid = false, ...props }: DangerButtonProps): ReactElement => {
  return (
    <Button
      {...props}
      variant="default"
      classNames={{
        root: [classes['root'], solid ? classes['dangerSolid'] : classes['danger']].join(' '),
        label: classes['label'],
      }}
    />
  )
}
