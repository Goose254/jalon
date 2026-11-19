// -- Imports bibliothèques --
import type { ChangeEvent, ReactElement, SyntheticEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { SegmentedFilter } from '@/components/ui/molecules/navigation/SegmentedFilter'
import type { SegmentedFilterOption } from '@/components/ui/molecules/types/navigation.types'
import { NarrowingFields } from '@/pages/admin/serviceAccounts/NarrowingFields'
import classes from '@/pages/admin/serviceAccounts/ServiceAccounts.module.css'
import type {
  ExpiryChoice,
  NarrowingDraft,
  TokenFormProps,
} from '@/pages/admin/serviceAccounts/serviceAccounts.types'
import { customBounds, EXPIRY_PRESETS } from '@/pages/admin/serviceAccounts/tokenForm.utils'

const NAME_MAX: number = 120

/** Formulaire d'un jeton : nom, échéance obligatoire (au plus un an) et restriction facultative. */
export const TokenForm = ({
  draft,
  grants,
  heldKeys,
  missing,
  onChange,
  onSubmit,
}: TokenFormProps): ReactElement => {
  const { t } = useTranslation('integrations')
  const bounds = customBounds()

  return (
    <form
      className={classes['form']}
      noValidate
      autoComplete="off"
      onSubmit={(event: SyntheticEvent<HTMLFormElement>): void => {
        event.preventDefault()
        onSubmit()
      }}
    >
      <InlineAlert tone="info">{t('tokens.dialog.help')}</InlineAlert>
      <TextField
        label={t('tokens.dialog.name')}
        hint={t('tokens.dialog.nameHint')}
        autoComplete="off"
        maxLength={NAME_MAX}
        data-autofocus
        value={draft.name}
        error={missing === 'name' ? t('tokens.dialog.nameMissing') : undefined}
        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
          onChange({ ...draft, name: event.currentTarget.value })
        }
      />
      <Box className={classes['form']}>
        <SegmentedFilter
          label={t('tokens.dialog.expiry')}
          value={draft.expiry}
          options={[
            ...EXPIRY_PRESETS.map((days: ExpiryChoice): SegmentedFilterOption => ({
              value: days,
              label: t('tokens.dialog.days', { count: Number(days) }),
            })),
            { value: 'custom', label: t('tokens.dialog.custom') },
          ]}
          onChange={(value: string): void => onChange({ ...draft, expiry: value as ExpiryChoice })}
        />
        {draft.expiry === 'custom' && (
          <TextField
            label={t('tokens.dialog.customDate')}
            hint={t('tokens.dialog.customDateHint')}
            type="date"
            min={bounds.min}
            max={bounds.max}
            value={draft.customDate}
            error={missing === 'expiry' ? t('tokens.dialog.customDateInvalid') : undefined}
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              onChange({ ...draft, customDate: event.currentTarget.value })
            }
          />
        )}
      </Box>
      <NarrowingFields
        grants={grants}
        heldKeys={heldKeys}
        draft={draft.narrowing}
        targetsMissing={missing === 'targets'}
        onChange={(narrowing: NarrowingDraft): void => onChange({ ...draft, narrowing })}
      />
    </form>
  )
}
