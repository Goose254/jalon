// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { PROJECT_ENTRY_TABS, type ProjectEntryTab } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import { SwitchField } from '@/components/ui/atoms/fields/SwitchField'
import { TextAreaField } from '@/components/ui/atoms/fields/TextAreaField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { Card } from '@/components/ui/molecules/cards/Card'
import { UserPicker } from '@/components/ui/molecules/pickers/UserPicker'
import { useProjectMutations } from '@/hooks/projects/useProjectMutations'
import { useProjectTabLabel } from '@/hooks/projects/useProjectTabLabel'
import type { SettingsFormProps } from '@/pages/projects/settings/settings.types'
import { settingsErrorKey } from '@/pages/projects/settings/settingsError.utils'
import classes from '@/pages/projects/shared/Projects.module.css'
import { PROJECT_TABS } from '@/router/constants'
import { settingsFormSchema } from '@/schemas/projects/projects.schemas'
import type { DirectoryUser } from '@/types/directory/directory.types'
import type { UpdateProjectInput } from '@/types/projects/projects.types'

/** Réglages modifiables du projet, dont son onglet d'ouverture et le suivi du temps ; la clé s'affiche en lecture seule. */
export const SettingsForm = ({ project }: SettingsFormProps): ReactElement => {
  const { t } = useTranslation('projects')
  const { update } = useProjectMutations(project.id)
  const [name, setName] = useState<string>(project.name)
  const [category, setCategory] = useState<string>(project.category ?? '')
  const [description, setDescription] = useState<string>(project.description)
  const [lead, setLead] = useState<DirectoryUser | null>(
    project.lead === null ? null : { ...project.lead, email: '' },
  )
  const [entryTab, setEntryTab] = useState<ProjectEntryTab>(project.entryTab)
  const [timeTracking, setTimeTracking] = useState<boolean>(project.timeTrackingEnabled)
  const [nameError, setNameError] = useState<string | null>(null)
  const [saved, setSaved] = useState<boolean>(false)

  const tabLabel: (tab: string) => string = useProjectTabLabel()
  const entryTabs: SelectOption[] = PROJECT_ENTRY_TABS.map(
    (tab: ProjectEntryTab): SelectOption => ({ value: tab, label: tabLabel(PROJECT_TABS[tab]) }),
  )

  const errorKey = update.isError ? settingsErrorKey(update.error) : null
  const nextCategory: string | null = category.trim() === '' ? null : category.trim()
  const leadChanged: boolean = (lead?.id ?? null) !== (project.lead?.id ?? null)
  const dirty: boolean =
    name.trim() !== project.name ||
    nextCategory !== project.category ||
    description !== project.description ||
    leadChanged ||
    entryTab !== project.entryTab ||
    timeTracking !== project.timeTrackingEnabled

  const submit = (): void => {
    const parsed = settingsFormSchema.safeParse({ name, category, description })
    setSaved(false)
    if (!parsed.success) {
      setNameError(t('settings.errors.name'))

      return
    }
    setNameError(null)
    const input: UpdateProjectInput = {
      ...(parsed.data.name !== project.name ? { name: parsed.data.name } : {}),
      ...(nextCategory !== project.category ? { category: nextCategory } : {}),
      ...(description !== project.description ? { description } : {}),
      ...(leadChanged ? { leadId: lead?.id ?? null } : {}),
      ...(entryTab !== project.entryTab ? { entryTab } : {}),
      ...(timeTracking !== project.timeTrackingEnabled
        ? { timeTrackingEnabled: timeTracking }
        : {}),
    }
    update.mutate(input, { onSuccess: (): void => setSaved(true) })
  }

  return (
    <Card
      title={t('settings.title')}
      description={t('settings.subtitle')}
    >
      <Box className={classes['cardBody']}>
        <TextField
          label={t('settings.name')}
          autoComplete="off"
          maxLength={120}
          value={name}
          error={nameError ?? undefined}
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            setName(event.currentTarget.value)
          }
        />
        <TextField
          label={t('settings.key')}
          hint={t('settings.keyNote')}
          mono
          readOnly
          value={project.key}
        />
        <TextField
          label={t('settings.category')}
          autoComplete="off"
          maxLength={60}
          value={category}
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            setCategory(event.currentTarget.value)
          }
        />
        <TextAreaField
          label={t('settings.description')}
          maxLength={4000}
          value={description}
          onChange={(event: ChangeEvent<HTMLTextAreaElement>): void =>
            setDescription(event.currentTarget.value)
          }
        />
        <UserPicker
          label={t('settings.lead')}
          value={lead}
          onChange={setLead}
          error={errorKey === 'inactive_user' ? t('settings.errors.inactive_user') : undefined}
        />
        <p className={classes['note']}>{t('settings.leadHint')}</p>
        <SelectField
          label={t('settings.entryTab')}
          hint={t('settings.entryTabHint')}
          options={entryTabs}
          value={entryTab}
          onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
            setEntryTab(event.currentTarget.value as ProjectEntryTab)
          }
        />
        <SwitchField
          label={t('settings.timeTracking')}
          hint={t('settings.timeTrackingHint')}
          checked={timeTracking}
          onChange={setTimeTracking}
        />
        {errorKey !== null && errorKey !== 'inactive_user' && (
          <InlineAlert tone="danger">{t(`settings.errors.${errorKey}`)}</InlineAlert>
        )}
        {saved && !dirty && <InlineAlert tone="ok">{t('settings.saved')}</InlineAlert>}
        <Box className={classes['actions']}>
          <PrimaryButton
            loading={update.isPending}
            disabled={!dirty}
            onClick={submit}
          >
            {t('settings.save')}
          </PrimaryButton>
        </Box>
      </Box>
    </Card>
  )
}
