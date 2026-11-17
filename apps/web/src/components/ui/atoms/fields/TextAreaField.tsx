// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Textarea } from '@mantine/core'

// -- Imports internes --
import fieldClasses from '@/components/ui/atoms/fields/Fields.module.css'
import classes from '@/components/ui/atoms/fields/TextAreaField.module.css'
import type { TextAreaFieldProps } from '@/components/ui/atoms/types/textarea.types'

/** Zone de texte multiligne : même étiquette, même boîte et mêmes états que le champ de texte. */
export const TextAreaField = ({
  hint,
  description,
  ...props
}: TextAreaFieldProps): ReactElement => {
  return (
    <Textarea
      {...props}
      size="md"
      minRows={4}
      autosize
      description={hint ?? description}
      inputWrapperOrder={['label', 'input', 'description', 'error']}
      classNames={{
        root: fieldClasses['root'],
        label: fieldClasses['label'],
        description: fieldClasses['description'],
        error: fieldClasses['error'],
        wrapper: fieldClasses['wrapper'],
        input: `${fieldClasses['input']} ${classes['input']}`,
      }}
    />
  )
}
