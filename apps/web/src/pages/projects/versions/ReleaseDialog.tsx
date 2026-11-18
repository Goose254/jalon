// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import type { VersionReleaseTreatment } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useVersionMutations } from '@/hooks/releases/useVersionMutations'
import { ReleaseError } from '@/pages/projects/releases/shared/ReleaseError'
import { ReleaseSummary } from '@/pages/projects/versions/ReleaseSummary'
import classes from '@/pages/projects/versions/Versions.module.css'
import { useGitlabReleaseOut } from '@/pages/projects/versions/useGitlabReleaseOut'
import type { ReleaseDialogProps } from '@/pages/projects/versions/versions.types'
import { unfinishedOf } from '@/pages/projects/versions/versions.utils'
import type { ReleaseVersionInput, Version } from '@/types/releases/releases.types'
import { todayDate } from '@/utils/calendarDate.utils'

const TREATMENTS: readonly VersionReleaseTreatment[] = ['keep', 'move', 'clear']

/**
 * Publication d'une version : ce qui est terminé et ce qui ne l'est pas, la date, et ce que deviennent les
 * tickets non terminés (rester, passer dans une autre version, perdre leur version). Le serveur décide : un
 * refus `unfinished_tickets` (des tickets ont changé depuis) s'affiche et la boîte se met à jour.
 */
export const ReleaseDialog = ({
  projectId,
  version,
  versions,
  opened,
  onClose,
}: ReleaseDialogProps): ReactElement => {
  const { t } = useTranslation('releases')
  const { release } = useVersionMutations(projectId)
  const gitlabRelease: boolean = useGitlabReleaseOut(projectId, version?.id ?? null, opened)
  const [date, setDate] = useState<string>(todayDate())
  const [treatment, setTreatment] = useState<VersionReleaseTreatment | ''>('')
  const [target, setTarget] = useState<string>('')
  const [missing, setMissing] = useState<'treatment' | 'target' | null>(null)
  const unfinished: number = version === null ? 0 : unfinishedOf(version.totals).issues
  const targets: Version[] = versions.filter(
    (other: Version): boolean => other.state === 'unreleased' && other.id !== version?.id,
  )

  const close = (): void => {
    setDate(todayDate())
    setTreatment('')
    setTarget('')
    setMissing(null)
    release.reset()
    onClose()
  }

  const submit = (): void => {
    if (version === null || release.isPending) {
      return
    }
    if (unfinished > 0 && treatment === '') {
      setMissing('treatment')

      return
    }
    if (unfinished > 0 && treatment === 'move' && target === '') {
      setMissing('target')

      return
    }
    setMissing(null)
    const input: ReleaseVersionInput = {
      ...(date === '' ? {} : { releaseDate: date }),
      ...(unfinished > 0 && treatment !== '' ? { unfinished: treatment } : {}),
      ...(unfinished > 0 && treatment === 'move' ? { moveToVersionId: target } : {}),
    }
    release.mutate({ id: version.id, input }, { onSuccess: close })
  }

  const treatmentOptions: SelectOption[] = [
    { value: '', label: t('versions.release.treatment') },
    ...TREATMENTS.map((value: VersionReleaseTreatment): SelectOption => ({
      value,
      label: t(`versions.release.${value}`),
      disabled: value === 'move' && targets.length === 0,
    })),
  ]
  const targetOptions: SelectOption[] = [
    { value: '', label: t('versions.release.moveToChoose') },
    ...targets.map((other: Version): SelectOption => ({ value: other.id, label: other.name })),
  ]

  return (
    <ConfirmDialog
      opened={opened}
      wide
      title={t('versions.release.title', { name: version?.name ?? '' })}
      confirmLabel={t('versions.release.confirm')}
      loading={release.isPending}
      onConfirm={submit}
      onCancel={close}
    >
      <Box className={classes['form']}>
        {version !== null && (
          <ReleaseSummary
            projectId={projectId}
            version={version}
            listed={opened}
          />
        )}
        {gitlabRelease && <InlineAlert tone="info">{t('versions.release.gitlab')}</InlineAlert>}
        <TextField
          type="date"
          label={t('versions.release.date')}
          hint={t('versions.release.dateHint')}
          value={date}
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            setDate(event.currentTarget.value)
          }
        />
        {unfinished > 0 && (
          <>
            <SelectField
              label={t('versions.release.treatment')}
              options={treatmentOptions}
              value={treatment}
              error={missing === 'treatment' ? t('versions.release.treatmentMissing') : undefined}
              onChange={(event: ChangeEvent<HTMLSelectElement>): void => {
                setTreatment(event.currentTarget.value as VersionReleaseTreatment | '')
                setMissing(null)
              }}
            />
            {treatment === 'move' && (
              <SelectField
                label={t('versions.release.moveTo')}
                options={targetOptions}
                value={target}
                error={missing === 'target' ? t('versions.release.moveToMissing') : undefined}
                onChange={(event: ChangeEvent<HTMLSelectElement>): void => {
                  setTarget(event.currentTarget.value)
                  setMissing(null)
                }}
              />
            )}
            {targets.length === 0 && (
              <InlineAlert tone="info">{t('versions.release.noTarget')}</InlineAlert>
            )}
          </>
        )}
        {release.isError && <ReleaseError error={release.error} />}
      </Box>
    </ConfirmDialog>
  )
}
