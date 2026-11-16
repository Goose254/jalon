// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Button } from '@mantine/core'

// -- Imports internes --
import classes from '@/components/ui/atoms/buttons/Buttons.module.css'
import type { UiButtonProps } from '@/components/ui/atoms/types/button.types'

/** Action principale de l'écran : marine. */
export const PrimaryButton = (props: UiButtonProps): ReactElement => {
  return (
    <Button
      {...props}
      variant="filled"
      classNames={{
        root: [classes['root'], classes['primary']].join(' '),
        label: classes['label'],
      }}
    />
  )
}
