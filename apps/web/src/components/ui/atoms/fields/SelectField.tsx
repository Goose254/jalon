// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { NativeSelect } from '@mantine/core'

// -- Imports internes --
import fieldClasses from '@/components/ui/atoms/fields/Fields.module.css'
import classes from '@/components/ui/atoms/fields/SelectField.module.css'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import type { SelectFieldProps, SelectOption } from '@/components/ui/atoms/types/select.types'

/** Liste de choix native : étiquette au-dessus, même boîte que le champ de texte, chevron à droite. */
export const SelectField = ({
  options,
  hint,
  description,
  ...props
}: SelectFieldProps): ReactElement => {
  return (
    <NativeSelect
      {...props}
      size="md"
      data={options.map((option: SelectOption): SelectOption => ({ ...option }))}
      description={hint ?? description}
      rightSection={<Icon name="chevD" />}
      inputWrapperOrder={['label', 'input', 'description', 'error']}
      classNames={{
        root: fieldClasses['root'],
        label: fieldClasses['label'],
        description: fieldClasses['description'],
        error: fieldClasses['error'],
        wrapper: fieldClasses['wrapper'],
        input: `${fieldClasses['input']} ${classes['input']}`,
        section: classes['section'],
      }}
    />
  )
}
