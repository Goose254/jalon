// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { TextInput } from '@mantine/core'

// -- Imports internes --
import classes from '@/components/ui/atoms/fields/Fields.module.css'
import type { TextFieldProps } from '@/components/ui/atoms/types/field.types'

/** Champ de texte : étiquette au-dessus, aide et erreur dessous, 46 px (40 px en petit). */
export const TextField = ({
  size = 'md',
  hint,
  description,
  mono = false,
  ...props
}: TextFieldProps): ReactElement => {
  return (
    <TextInput
      {...props}
      size={size}
      description={hint ?? description}
      inputWrapperOrder={['label', 'input', 'description', 'error']}
      classNames={{
        root: classes['root'],
        label: classes['label'],
        description: classes['description'],
        error: classes['error'],
        wrapper: classes['wrapper'],
        input: mono ? `${classes['input']} ${classes['mono']}` : classes['input'],
        section: classes['section'],
      }}
    />
  )
}
