// -- Imports bibliothèques --
import { useState, type ReactElement, type SubmitEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { Card } from '@/components/ui/molecules/cards/Card'
import classes from '@/pages/admin/settings/Settings.module.css'
import { GeneralFields } from '@/pages/admin/settings/forms/GeneralFields'
import { generalDraftFrom } from '@/pages/admin/settings/forms/draft.utils'
import type { GeneralDraft } from '@/pages/admin/settings/forms/types'
import type { SettingsSectionProps } from '@/pages/admin/settings/types'
import { settingsErrorKey } from '@/pages/setup/steps/failure.utils'

/** Nom, fuseau horaire et format de date : l'interface et les courriels les reprennent aussitôt. */
export const GeneralSection = ({
  view,
  mutations,
}: SettingsSectionProps<'general'>): ReactElement => {
  const { t } = useTranslation('settings')
  const [draft, setDraft] = useState<GeneralDraft>(generalDraftFrom(view))
  const save = mutations.saveGeneral

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault()
    if (draft.name.trim() !== '') {
      save.mutate({ ...draft, name: draft.name.trim() })
    }
  }

  return (
    <Card
      title={t('page.general.title')}
      description={t('page.general.description')}
    >
      <form
        noValidate
        className={classes['form']}
        onSubmit={handleSubmit}
      >
        {save.isError && (
          <InlineAlert tone="danger">{t(`errors.${settingsErrorKey(save.error)}`)}</InlineAlert>
        )}
        {save.isSuccess && <InlineAlert tone="ok">{t('page.saved')}</InlineAlert>}
        <GeneralFields
          draft={draft}
          nameMissing={draft.name.trim() === ''}
          disabled={save.isPending}
          onChange={(next: GeneralDraft): void => {
            setDraft(next)
            save.reset()
          }}
        />
        <Box className={classes['actions']}>
          <PrimaryButton
            type="submit"
            loading={save.isPending}
          >
            {t('page.save')}
          </PrimaryButton>
        </Box>
      </form>
    </Card>
  )
}
