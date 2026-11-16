// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, PinInput } from '@mantine/core'

// -- Imports internes --
import classes from '@/components/ui/atoms/fields/Fields.module.css'
import type { CodeFieldProps } from '@/components/ui/atoms/types/field.types'

/** Nombre de chiffres du code à usage unique. */
const CODE_LENGTH: number = 6

/** Code à six chiffres : une case par chiffre, saisie numérique, remplissage automatique par le navigateur. */
export const CodeField = ({
  value,
  onChange,
  onComplete,
  label,
  error = false,
  disabled = false,
  autoFocus = false,
}: CodeFieldProps): ReactElement => {
  const { t } = useTranslation()

  return (
    <Box
      role="group"
      aria-label={label}
    >
      <PinInput
        length={CODE_LENGTH}
        type="number"
        inputMode="numeric"
        oneTimeCode
        placeholder=""
        ariaLabel={t('ui.field.codeDigit')}
        value={value}
        onChange={onChange}
        onComplete={onComplete}
        error={error}
        disabled={disabled}
        autoFocus={autoFocus}
        classNames={{
          root: classes['codeRoot'],
          pinInput: classes['codeCell'],
          input: classes['codeBox'],
        }}
      />
    </Box>
  )
}
