// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { PasswordInput } from '@mantine/core'

// -- Imports internes --
import classes from '@/components/ui/atoms/fields/Fields.module.css'
import type { PasswordFieldProps } from '@/components/ui/atoms/types/field.types'

/** Champ de mot de passe avec bouton pour afficher ou masquer la saisie. */
export const PasswordField = ({
  hint,
  description,
  visibilityToggleButtonProps,
  ...props
}: PasswordFieldProps): ReactElement => {
  const { t } = useTranslation()

  return (
    <PasswordInput
      {...props}
      size="md"
      description={hint ?? description}
      visibilityToggleButtonProps={{
        'aria-label': t('ui.field.togglePassword'),
        ...visibilityToggleButtonProps,
      }}
      inputWrapperOrder={['label', 'input', 'description', 'error']}
      classNames={{
        root: classes['root'],
        label: classes['label'],
        description: classes['description'],
        error: classes['error'],
        wrapper: classes['wrapper'],
        input: `${classes['input']} ${classes['passwordWrapper']}`,
        innerInput: classes['passwordInner'],
        visibilityToggle: classes['visibilityToggle'],
      }}
    />
  )
}
