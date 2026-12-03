// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Button } from '@mantine/core'

// -- Imports internes --
import { PoleLoader } from '@/components/ui/atoms/brand/loaders/PoleLoader'
import classes from '@/components/ui/atoms/buttons/Buttons.module.css'
import { BUTTON_LOADER_SIZE } from '@/components/ui/atoms/constants/button.constants'
import type { UiButtonProps } from '@/components/ui/atoms/types/button.types'

/** Action courante : fond relevé et bordure. */
export const DefaultButton = (props: UiButtonProps): ReactElement => {
  return (
    <Button
      {...props}
      variant="default"
      loaderProps={{
        children: (
          <PoleLoader
            variant="run"
            size={BUTTON_LOADER_SIZE[props.size ?? 'md']}
            tone="color"
          />
        ),
      }}
      classNames={{
        root: [classes['root'], classes['default']].join(' '),
        label: classes['label'],
      }}
    />
  )
}
