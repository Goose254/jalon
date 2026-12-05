// -- Imports bibliothèques --
import type { KeyboardEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { AssigneePicker } from '@/components/ui/molecules/pickers/AssigneePicker'
import classes from '@/pages/projects/tickets/view/View.module.css'
import type { AssigneeEditorProps } from '@/pages/projects/tickets/view/view.types'
import type { UserRef } from '@/types/issues/issues.types'

/** Éditeur sur place du responsable : la recherche s'ouvre aussitôt, un choix s'enregistre ; Échap annule. */
export const AssigneeEditor = ({
  projectId,
  label,
  current,
  self,
  saving,
  onSave,
  close,
}: AssigneeEditorProps): ReactElement => {
  const { t } = useTranslation('tickets')

  return (
    // Échap annule d'où que vienne la frappe dans l'éditeur.

    <Box
      className={classes['inlineForm']}
      onKeyDown={(event: KeyboardEvent<HTMLDivElement>): void => {
        if (event.key === 'Escape') {
          event.stopPropagation()
          close()
        }
      }}
    >
      <AssigneePicker
        projectId={projectId}
        label={label}
        hideLabel
        value={current?.id ?? null}
        current={current}
        self={self}
        unassignedLabel={t('fields.unassigned')}
        startOpen
        disabled={saving}
        onChange={(person: UserRef | null): void => {
          if ((person?.id ?? null) === (current?.id ?? null)) {
            close()

            return
          }
          void onSave(person?.id ?? null).then((saved: boolean): void => {
            if (saved) {
              close()
            }
          })
        }}
      />
      <Box className={classes['inlineActions']}>
        <DefaultButton
          size="sm"
          onClick={close}
        >
          {t('view.cancel')}
        </DefaultButton>
      </Box>
    </Box>
  )
}
