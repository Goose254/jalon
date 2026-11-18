// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, useOutletContext } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DangerButton } from '@/components/ui/atoms/buttons/DangerButton'
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { TextAreaField } from '@/components/ui/atoms/fields/TextAreaField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { Card } from '@/components/ui/molecules/cards/Card'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useSpaceMutations } from '@/hooks/spaces/useSpaceMutations'
import projectClasses from '@/pages/projects/shared/Projects.module.css'
import { SpaceError } from '@/pages/spaces/shared/SpaceError'
import type { SpaceContext } from '@/pages/spaces/shared/spaces.shared.types'
import { spacePath } from '@/router/constants'
import type { UpdateSpaceInput } from '@/types/spaces/spaces.types'

/** Réglages d'un espace autonome (nom, description) et son archivage ; la clé est en lecture seule. */
export const SpaceGeneralTab = (): ReactElement => {
  const { t } = useTranslation('spaces')
  const { space } = useOutletContext<SpaceContext>()
  const { update, archive, restore } = useSpaceMutations(space.id)
  const [name, setName] = useState<string>(space.name)
  const [description, setDescription] = useState<string>(space.description)
  const [nameError, setNameError] = useState<string | null>(null)
  const [saved, setSaved] = useState<boolean>(false)
  const [confirming, setConfirming] = useState<boolean>(false)
  const archived: boolean = space.archivedAt !== null
  const lifecycle = archived ? restore : archive
  const dirty: boolean = name.trim() !== space.name || description !== space.description

  if (!space.permissions.includes('space.settings.manage')) {
    return (
      <Navigate
        to={spacePath(space.key)}
        replace
      />
    )
  }

  const submit = (): void => {
    setSaved(false)
    if (name.trim() === '' || name.trim().length > 120) {
      setNameError(t('settings.general.errors.name'))

      return
    }
    setNameError(null)
    const input: UpdateSpaceInput = {
      ...(name.trim() !== space.name ? { name: name.trim() } : {}),
      ...(description !== space.description ? { description } : {}),
    }
    update.mutate(input, { onSuccess: (): void => setSaved(true) })
  }

  const close = (): void => {
    setConfirming(false)
    lifecycle.reset()
  }

  return (
    <Box className={projectClasses['formStack']}>
      <Card
        title={t('settings.general.title')}
        description={t('settings.general.subtitle')}
      >
        <Box className={projectClasses['cardBody']}>
          <TextField
            label={t('settings.general.name')}
            autoComplete="off"
            maxLength={120}
            value={name}
            error={nameError ?? undefined}
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              setName(event.currentTarget.value)
            }
          />
          <TextField
            label={t('settings.general.key')}
            hint={t('settings.general.keyNote')}
            mono
            readOnly
            value={space.key}
          />
          <TextAreaField
            label={t('settings.general.description')}
            maxLength={4000}
            value={description}
            onChange={(event: ChangeEvent<HTMLTextAreaElement>): void =>
              setDescription(event.currentTarget.value)
            }
          />
          {update.isError && <SpaceError error={update.error} />}
          {saved && !dirty && <InlineAlert tone="ok">{t('settings.general.saved')}</InlineAlert>}
          <Box className={projectClasses['actions']}>
            <PrimaryButton
              loading={update.isPending}
              disabled={!dirty}
              onClick={submit}
            >
              {t('settings.general.save')}
            </PrimaryButton>
          </Box>
        </Box>
      </Card>
      <Card
        title={t('settings.archive.title')}
        description={
          archived ? t('settings.archive.textArchived') : t('settings.archive.textActive')
        }
      >
        <Box className={projectClasses['cardBody']}>
          <Box className={projectClasses['actions']}>
            {archived ? (
              <DefaultButton onClick={(): void => setConfirming(true)}>
                {t('settings.archive.restore')}
              </DefaultButton>
            ) : (
              <DangerButton onClick={(): void => setConfirming(true)}>
                {t('settings.archive.archive')}
              </DangerButton>
            )}
          </Box>
        </Box>
        <ConfirmDialog
          opened={confirming}
          tone={archived ? 'default' : 'danger'}
          title={t(archived ? 'settings.archive.restoreTitle' : 'settings.archive.archiveTitle', {
            name: space.name,
          })}
          confirmLabel={t(
            archived ? 'settings.archive.restoreConfirm' : 'settings.archive.archiveConfirm',
          )}
          loading={lifecycle.isPending}
          onConfirm={(): void => lifecycle.mutate(undefined, { onSuccess: close })}
          onCancel={close}
        >
          <p className={projectClasses['lead']}>
            {t(archived ? 'settings.archive.restoreBody' : 'settings.archive.archiveBody')}
          </p>
          {lifecycle.isError && <SpaceError error={lifecycle.error} />}
        </ConfirmDialog>
      </Card>
    </Box>
  )
}
