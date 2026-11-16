// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Button } from '@mantine/core'

// -- Imports internes --
import classes from '@/components/ui/atoms/buttons/Buttons.module.css'
import type { UiButtonProps } from '@/components/ui/atoms/types/button.types'

/** Action courante : fond relevé et bordure. */
export const DefaultButton = (props: UiButtonProps): ReactElement => {
  return (
    <Button
      {...props}
      variant="default"
      classNames={{
        root: [classes['root'], classes['default']].join(' '),
        label: classes['label'],
      }}
    />
  )
}
