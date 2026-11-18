// -- Imports bibliothèques --
import { useState, type ChangeEvent, type KeyboardEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import classes from '@/pages/spaces/page/Page.module.css'
import type { SaveVersionDialogProps } from '@/pages/spaces/page/history/history.types'
import { SpaceError } from '@/pages/spaces/shared/SpaceError'

/** Libellé maximal d'une version, le même que côté serveur. */
const LABEL_MAX: number = 100

/** « Enregistrer une version » : un libellé facultatif ; rien n'ayant changé, le libellé va sur la dernière version. */
export const SaveVersionDialog = ({
  mutations,
  opened,
  onClose,
}: SaveVersionDialogProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const [label, setLabel] = useState<string>('')
  const { create } = mutations

  const close = (): void => {
    setLabel('')
    create.reset()
    onClose()
  }

  const submit = (): void => {
    if (!create.isPending) {
      create.mutate(label.trim(), { onSuccess: (): void => close() })
    }
  }

  return (
    <ConfirmDialog
      opened={opened}
      title={t('history.save.title')}
      confirmLabel={t('history.save.confirm')}
      loading={create.isPending}
      onConfirm={submit}
      onCancel={close}
    >
      <Box className={classes['dialogBody']}>
        <p>{t('history.save.text')}</p>
        <TextField
          label={t('history.save.label')}
          hint={t('history.save.hint')}
          autoComplete="off"
          autoFocus
          maxLength={LABEL_MAX}
          value={label}
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            setLabel(event.currentTarget.value)
          }
          onKeyDown={(event: KeyboardEvent<HTMLInputElement>): void => {
            if (event.key === 'Enter') {
              submit()
            }
          }}
        />
        {create.isError && <SpaceError error={create.error} />}
        {create.isSuccess && !create.data.created && (
          <InlineAlert tone="info">{t('history.save.unchanged')}</InlineAlert>
        )}
      </Box>
    </ConfirmDialog>
  )
}
