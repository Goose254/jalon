// -- Imports bibliothèques --
import type { ChangeEvent, KeyboardEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, type NavigateFunction } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { TextAreaField } from '@/components/ui/atoms/fields/TextAreaField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import type { CreateSpaceDialogProps, CreateSpaceForm } from '@/pages/spaces/list/list.types'
import { useCreateSpaceForm } from '@/pages/spaces/list/useCreateSpaceForm'
import classes from '@/pages/spaces/shared/Spaces.module.css'
import { spacePath } from '@/router/constants'
import type { SpaceView } from '@/types/spaces/spaces.types'

/** Création d'un espace autonome : nom, clé suggérée et modifiable, description. */
export const CreateSpaceDialog = ({ opened, onClose }: CreateSpaceDialogProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const navigate: NavigateFunction = useNavigate()
  const form: CreateSpaceForm = useCreateSpaceForm((space: SpaceView): void => {
    onClose()
    void navigate(spacePath(space.key))
  })

  const close = (): void => {
    form.reset()
    onClose()
  }

  const submitOnEnter = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Enter') {
      form.submit()
    }
  }

  return (
    <ConfirmDialog
      opened={opened}
      title={t('create.title')}
      confirmLabel={t('create.submit')}
      loading={form.pending}
      onConfirm={form.submit}
      onCancel={close}
    >
      <Box className={classes['dialogBody']}>
        <TextField
          label={t('create.name')}
          placeholder={t('create.namePlaceholder')}
          autoComplete="off"
          autoFocus
          maxLength={120}
          value={form.name}
          error={form.fieldErrors.name}
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            form.setName(event.currentTarget.value)
          }
          onKeyDown={submitOnEnter}
        />
        <TextField
          label={t('create.key')}
          hint={t('create.keyHint')}
          mono
          autoComplete="off"
          maxLength={10}
          value={form.key}
          error={form.fieldErrors.key}
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            form.setKey(event.currentTarget.value)
          }
          onKeyDown={submitOnEnter}
        />
        <TextAreaField
          label={t('create.description')}
          maxLength={4000}
          value={form.description}
          onChange={(event: ChangeEvent<HTMLTextAreaElement>): void =>
            form.setDescription(event.currentTarget.value)
          }
        />
        {form.problem !== null && <InlineAlert tone="danger">{form.problem}</InlineAlert>}
      </Box>
    </ConfirmDialog>
  )
}
