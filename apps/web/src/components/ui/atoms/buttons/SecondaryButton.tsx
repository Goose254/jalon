// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Button } from '@mantine/core'

// -- Imports internes --
import classes from '@/components/ui/atoms/buttons/Buttons.module.css'
import type { UiButtonProps } from '@/components/ui/atoms/types/button.types'

/** Action secondaire discrète, sans fond ni bordure. */
export const SecondaryButton = (props: UiButtonProps): ReactElement => {
  return (
    <Button
      {...props}
      variant="subtle"
      classNames={{ root: [classes['root'], classes['subtle']].join(' '), label: classes['label'] }}
    />
  )
}
