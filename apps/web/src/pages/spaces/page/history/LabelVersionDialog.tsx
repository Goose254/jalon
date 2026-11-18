// -- Imports bibliothèques --
import { useState, type ChangeEvent, type KeyboardEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import classes from '@/pages/spaces/page/Page.module.css'
import type { LabelVersionDialogProps } from '@/pages/spaces/page/history/history.types'
import { SpaceError } from '@/pages/spaces/shared/SpaceError'

const LABEL_MAX: number = 100

/** Libellé d'une version : le poser, le changer ou le retirer. */
export const LabelVersionDialog = ({
  version,
  mutations,
  onClose,
}: LabelVersionDialogProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const { label: mutation } = mutations
  const [draft, setDraft] = useState<string | null>(null)
  const value: string = draft ?? version?.label ?? ''

  const close = (): void => {
    setDraft(null)
    mutation.reset()
    onClose()
  }

  const save = (label: string | null): void => {
    if (version !== null && !mutation.isPending) {
      mutation.mutate({ versionId: version.id, label }, { onSuccess: (): void => close() })
    }
  }

  return (
    <ConfirmDialog
      opened={version !== null}
      title={t('history.labelDialog.title', { number: version?.sequence ?? 0 })}
      confirmLabel={t('history.labelDialog.confirm')}
      loading={mutation.isPending}
      onConfirm={(): void => save(value.trim() === '' ? null : value.trim())}
      onCancel={close}
    >
      <Box className={classes['dialogBody']}>
        <TextField
          label={t('history.labelDialog.field')}
          autoComplete="off"
          autoFocus
          maxLength={LABEL_MAX}
          value={value}
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            setDraft(event.currentTarget.value)
          }
          onKeyDown={(event: KeyboardEvent<HTMLInputElement>): void => {
            if (event.key === 'Enter') {
              save(value.trim() === '' ? null : value.trim())
            }
          }}
        />
        {version?.label !== null && version?.label !== undefined && (
          <Box>
            <DefaultButton
              size="sm"
              onClick={(): void => save(null)}
            >
              {t('history.labelDialog.clear')}
            </DefaultButton>
          </Box>
        )}
        {mutation.isError && <SpaceError error={mutation.error} />}
      </Box>
    </ConfirmDialog>
  )
}
