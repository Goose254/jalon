// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Button } from '@mantine/core'

// -- Imports internes --
import { PoleLoader } from '@/components/ui/atoms/brand/loaders/PoleLoader'
import classes from '@/components/ui/atoms/buttons/Buttons.module.css'
import { BUTTON_LOADER_SIZE } from '@/components/ui/atoms/constants/button.constants'
import type { UiButtonProps } from '@/components/ui/atoms/types/button.types'

/** Action principale de l'écran : marine. */
export const PrimaryButton = (props: UiButtonProps): ReactElement => {
  return (
    <Button
      {...props}
      variant="filled"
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
        root: [classes['root'], classes['primary']].join(' '),
        label: classes['label'],
      }}
    />
  )
}
