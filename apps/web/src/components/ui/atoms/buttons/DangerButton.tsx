// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Button } from '@mantine/core'

// -- Imports internes --
import { PoleLoader } from '@/components/ui/atoms/brand/loaders/PoleLoader'
import classes from '@/components/ui/atoms/buttons/Buttons.module.css'
import { BUTTON_LOADER_SIZE } from '@/components/ui/atoms/constants/button.constants'
import type { DangerButtonProps } from '@/components/ui/atoms/types/button.types'

/** Action destructive : cernée en cramoisi pour déclencher, pleine pour confirmer (`solid`). */
export const DangerButton = ({ solid = false, ...props }: DangerButtonProps): ReactElement => {
  return (
    <Button
      {...props}
      variant="default"
      loaderProps={{
        children: (
          <PoleLoader
            variant="run"
            size={BUTTON_LOADER_SIZE[props.size ?? 'md']}
            tone="mono"
          />
        ),
      }}
      classNames={{
        root: [classes['root'], solid ? classes['dangerSolid'] : classes['danger']].join(' '),
        label: classes['label'],
      }}
    />
  )
}
