// -- Imports bibliothèques --
import { useId, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, CopyButton, Input } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import fieldClasses from '@/components/ui/atoms/fields/Fields.module.css'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import classes from '@/components/ui/molecules/navigation/Navigation.module.css'
import type { CopyFieldProps } from '@/components/ui/molecules/types/navigation.types'

/** Champ en lecture seule et bouton qui copie sa valeur dans le presse-papiers (lien d'invitation, clé). */
export const CopyField = ({ label, value, hint }: CopyFieldProps): ReactElement => {
  const { t } = useTranslation()
  const inputId: string = useId()

  return (
    <Input.Wrapper
      id={inputId}
      label={label}
      description={hint}
      inputWrapperOrder={['label', 'input', 'description']}
      classNames={{
        root: fieldClasses['root'],
        label: fieldClasses['label'],
        description: fieldClasses['description'],
      }}
    >
      <CopyButton value={value}>
        {({ copied, copy }: { copied: boolean; copy: () => void }): ReactElement => (
          <Box className={classes['copyRow']}>
            <Input
              id={inputId}
              value={value}
              readOnly
              classNames={{
                wrapper: classes['copyWrapper'],
                input: `${fieldClasses['input']} ${classes['copyInput']}`,
              }}
            />
            <DefaultButton
              onClick={copy}
              leftSection={<Icon name={copied ? 'check' : 'copy'} />}
            >
              {copied ? t('ui.copy.done') : t('ui.copy.action')}
            </DefaultButton>
          </Box>
        )}
      </CopyButton>
    </Input.Wrapper>
  )
}
