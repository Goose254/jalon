// -- Imports bibliothèques --
import type { ChangeEvent, KeyboardEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, type NavigateFunction } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { TextAreaField } from '@/components/ui/atoms/fields/TextAreaField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { UserPicker } from '@/components/ui/molecules/pickers/UserPicker'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import type {
  CreateProjectDialogProps,
  CreateProjectForm,
} from '@/pages/projects/create/create.types'
import { useCreateProjectForm } from '@/pages/projects/create/useCreateProjectForm'
import classes from '@/pages/projects/shared/Projects.module.css'
import { projectPath } from '@/router/constants'
import type { Project } from '@/types/projects/projects.types'

/** Création d'un projet : nom, clé suggérée et modifiable, catégorie, description et responsable. */
export const CreateProjectDialog = ({
  opened,
  onClose,
}: CreateProjectDialogProps): ReactElement => {
  const { t } = useTranslation('projects')
  const navigate: NavigateFunction = useNavigate()

  const form: CreateProjectForm = useCreateProjectForm((project: Project): void => {
    onClose()
    void navigate(projectPath(project.id))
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
        <TextField
          label={t('create.category')}
          hint={t('create.categoryHint')}
          autoComplete="off"
          maxLength={60}
          value={form.category}
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            form.setCategory(event.currentTarget.value)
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
        <UserPicker
          label={t('create.lead')}
          value={form.lead}
          onChange={form.setLead}
          error={form.fieldErrors.lead}
        />
        <p className={classes['note']}>{t('create.leadHint')}</p>
        {form.problem !== null && <InlineAlert tone="danger">{form.problem}</InlineAlert>}
      </Box>
    </ConfirmDialog>
  )
}
