// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import { SwitchField } from '@/components/ui/atoms/fields/SwitchField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { CopyField } from '@/components/ui/molecules/fields/CopyField'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import classes from '@/pages/projects/settings/mail/Mail.module.css'
import type { ProjectMailFormProps } from '@/pages/projects/settings/mail/mail.types'
import shared from '@/pages/projects/settings/shared/Settings.module.css'
import type { IssueType } from '@/types/workflow/workflow.types'

const DEFAULT_TYPE: string = ''

/** Interrupteur, adresse à copier ou régénérer, type et modèle des tickets créés, et qui peut écrire. */
export const ProjectMailForm = ({ view, types, mutations }: ProjectMailFormProps): ReactElement => {
  const { t } = useTranslation('projectSettings')
  const [enabled, setEnabled] = useState<boolean>(view.enabled)
  const [typeId, setTypeId] = useState<string>(view.typeId ?? DEFAULT_TYPE)
  const [applyTemplate, setApplyTemplate] = useState<boolean>(view.applyTemplate)
  const [confirming, setConfirming] = useState<boolean>(false)
  const { save, regenerate } = mutations
  const options: SelectOption[] = [
    { value: DEFAULT_TYPE, label: t('mail.defaultType') },
    ...types
      .filter((type: IssueType): boolean => !type.isEpic && !type.isSubtask)
      .map((type: IssueType): SelectOption => ({ value: type.id, label: type.name })),
  ]

  return (
    <Box className={`${shared['form']} ${shared['padded']}`}>
      {!view.instanceEnabled && <InlineAlert tone="warn">{t('mail.instanceOff')}</InlineAlert>}
      {(save.isError || regenerate.isError) && (
        <InlineAlert tone="danger">{t('mail.failed')}</InlineAlert>
      )}
      {save.isSuccess && <InlineAlert tone="ok">{t('mail.saved')}</InlineAlert>}
      <SwitchField
        label={t('mail.enabled')}
        hint={t('mail.enabledHint')}
        checked={enabled}
        disabled={save.isPending}
        onChange={(next: boolean): void => {
          setEnabled(next)
          save.reset()
        }}
      />
      {view.address === null ? (
        <p className={shared['note']}>{t('mail.noAddress')}</p>
      ) : (
        <CopyField
          label={t('mail.address')}
          value={view.address}
          hint={t('mail.addressHint')}
        />
      )}
      <SelectField
        label={t('mail.type')}
        value={typeId}
        options={options}
        disabled={save.isPending}
        onChange={(event: ChangeEvent<HTMLSelectElement>): void => {
          setTypeId(event.currentTarget.value)
          save.reset()
        }}
      />
      <SwitchField
        label={t('mail.applyTemplate')}
        hint={t('mail.applyTemplateHint')}
        checked={applyTemplate}
        disabled={save.isPending}
        onChange={(next: boolean): void => {
          setApplyTemplate(next)
          save.reset()
        }}
      />
      <Box>
        <p className={shared['note']}>{t('mail.rulesTitle')}</p>
        <ul className={classes['rules']}>
          <li>{t('mail.ruleWho')}</li>
          <li>{t('mail.ruleFrom')}</li>
          <li>{t('mail.ruleReplies')}</li>
          <li>{t('mail.ruleDropped')}</li>
        </ul>
      </Box>
      <Box className={classes['actions']}>
        <PrimaryButton
          loading={save.isPending}
          onClick={(): void =>
            save.mutate({ enabled, typeId: typeId === DEFAULT_TYPE ? null : typeId, applyTemplate })
          }
        >
          {t('common.save')}
        </PrimaryButton>
        {view.address !== null && (
          <SecondaryButton
            disabled={save.isPending}
            onClick={(): void => {
              regenerate.reset()
              setConfirming(true)
            }}
          >
            {t('mail.regenerate')}
          </SecondaryButton>
        )}
      </Box>
      <ConfirmDialog
        opened={confirming}
        tone="danger"
        title={t('mail.regenerateTitle')}
        confirmLabel={t('mail.regenerate')}
        loading={regenerate.isPending}
        onCancel={(): void => setConfirming(false)}
        onConfirm={(): void =>
          regenerate.mutate(undefined, { onSettled: (): void => setConfirming(false) })
        }
      >
        <p className={shared['note']}>{t('mail.regenerateBody')}</p>
      </ConfirmDialog>
    </Box>
  )
}
