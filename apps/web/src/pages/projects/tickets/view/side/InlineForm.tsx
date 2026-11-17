// -- Imports bibliothèques --
import type { KeyboardEvent, ReactElement, SubmitEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import classes from '@/pages/projects/tickets/view/View.module.css'
import type { InlineFormProps } from '@/pages/projects/tickets/view/view.types'

/** Éditeur sur place : le contrôle, puis enregistrer et annuler ; Entrée enregistre, Échap annule. */
export const InlineForm = ({
  children,
  pending,
  onSave,
  onCancel,
}: InlineFormProps): ReactElement => {
  const { t } = useTranslation('tickets')

  return (
    // Échap annule d'où que vienne la frappe dans le formulaire.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <form
      className={classes['inlineForm']}
      noValidate
      onSubmit={(event: SubmitEvent<HTMLFormElement>): void => {
        event.preventDefault()
        onSave()
      }}
      // Échap annule d'où que vienne la frappe dans le formulaire.

      onKeyDown={(event: KeyboardEvent<HTMLFormElement>): void => {
        if (event.key === 'Escape') {
          event.stopPropagation()
          onCancel()
        } else if (event.key === 'Enter' && event.target instanceof HTMLSelectElement) {
          event.preventDefault()
          onSave()
        }
      }}
    >
      {children}
      <Box className={classes['inlineActions']}>
        <PrimaryButton
          size="sm"
          type="submit"
          loading={pending}
        >
          {t('view.save')}
        </PrimaryButton>
        <DefaultButton
          size="sm"
          onClick={onCancel}
        >
          {t('view.cancel')}
        </DefaultButton>
      </Box>
    </form>
  )
}
