// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement, type SyntheticEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { PLANNING_TEXT_MAX, VERSION_NAME_MAX } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { TextAreaField } from '@/components/ui/atoms/fields/TextAreaField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useVersionMutations } from '@/hooks/releases/useVersionMutations'
import { ReleaseError } from '@/pages/projects/releases/shared/ReleaseError'
import { releaseErrorKey } from '@/pages/projects/releases/shared/releaseError.utils'
import classes from '@/pages/projects/versions/Versions.module.css'
import type { VersionFormDialogProps } from '@/pages/projects/versions/versions.types'
import type { CreateVersionInput, UpdateVersionInput } from '@/types/releases/releases.types'

/** Texte d'un champ de date vide : l'API attend `null` pour effacer une date. */
const dateOrNull = (value: string): string | null => (value === '' ? null : value)

/** Création d'une version, ou nom, description et dates d'une version existante. */
export const VersionFormDialog = ({
  projectId,
  version,
  opened,
  onClose,
}: VersionFormDialogProps): ReactElement => {
  const { t } = useTranslation('releases')
  const { create, update } = useVersionMutations(projectId)
  const [name, setName] = useState<string>(version?.name ?? '')
  const [description, setDescription] = useState<string>(version?.description ?? '')
  const [startDate, setStartDate] = useState<string>(version?.startDate ?? '')
  const [releaseDate, setReleaseDate] = useState<string>(version?.releaseDate ?? '')
  const [nameMissing, setNameMissing] = useState<boolean>(false)
  const mutation = version === null ? create : update
  const failedName: boolean = mutation.isError && releaseErrorKey(mutation.error) === 'name_taken'
  const datesReversed: boolean = startDate !== '' && releaseDate !== '' && releaseDate < startDate

  const close = (): void => {
    setName(version?.name ?? '')
    setDescription(version?.description ?? '')
    setStartDate(version?.startDate ?? '')
    setReleaseDate(version?.releaseDate ?? '')
    setNameMissing(false)
    create.reset()
    update.reset()
    onClose()
  }

  const submit = (): void => {
    if (mutation.isPending) {
      return
    }
    const trimmed: string = name.trim()
    if (trimmed === '') {
      setNameMissing(true)

      return
    }
    setNameMissing(false)
    if (datesReversed) {
      return
    }
    if (version === null) {
      const input: CreateVersionInput = {
        name: trimmed,
        ...(description.trim() === '' ? {} : { description: description.trim() }),
        ...(startDate === '' ? {} : { startDate }),
        ...(releaseDate === '' ? {} : { releaseDate }),
      }
      create.mutate(input, { onSuccess: close })

      return
    }
    const change: UpdateVersionInput = {
      ...(trimmed === version.name ? {} : { name: trimmed }),
      ...(description.trim() === version.description ? {} : { description: description.trim() }),
      ...(startDate === (version.startDate ?? '') ? {} : { startDate: dateOrNull(startDate) }),
      ...(releaseDate === (version.releaseDate ?? '')
        ? {}
        : { releaseDate: dateOrNull(releaseDate) }),
    }
    if (Object.keys(change).length === 0) {
      close()

      return
    }
    update.mutate({ id: version.id, change }, { onSuccess: close })
  }

  return (
    <ConfirmDialog
      opened={opened}
      wide
      title={version === null ? t('versions.form.createTitle') : t('versions.form.editTitle')}
      confirmLabel={version === null ? t('common.create') : t('common.save')}
      loading={mutation.isPending}
      onConfirm={submit}
      onCancel={close}
    >
      <form
        className={classes['form']}
        noValidate
        onSubmit={(event: SyntheticEvent<HTMLFormElement>): void => {
          event.preventDefault()
          submit()
        }}
      >
        <TextField
          label={t('versions.form.name')}
          autoComplete="off"
          maxLength={VERSION_NAME_MAX}
          data-autofocus
          value={name}
          error={
            nameMissing
              ? t('versions.form.nameMissing')
              : failedName
                ? t('errors.name_taken')
                : undefined
          }
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            setName(event.currentTarget.value)
          }
        />
        <TextAreaField
          label={t('versions.form.description')}
          maxLength={PLANNING_TEXT_MAX}
          value={description}
          onChange={(event: ChangeEvent<HTMLTextAreaElement>): void =>
            setDescription(event.currentTarget.value)
          }
        />
        <Box className={classes['pair']}>
          <TextField
            type="date"
            label={t('versions.form.startDate')}
            value={startDate}
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              setStartDate(event.currentTarget.value)
            }
          />
          <TextField
            type="date"
            label={t('versions.form.releaseDate')}
            value={releaseDate}
            error={datesReversed ? t('versions.form.datesOrder') : undefined}
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              setReleaseDate(event.currentTarget.value)
            }
          />
        </Box>
        {mutation.isError && !failedName && <ReleaseError error={mutation.error} />}
      </form>
    </ConfirmDialog>
  )
}
