// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { AVATAR_PRESETS } from '@jalon/shared'
import type { AvatarPreset } from '@jalon/shared'

// -- Imports internes --
import { AvatarPresetPicker } from '@/components/ui/molecules/fields/AvatarPresetPicker'
import type { AvatarPresetOption } from '@/components/ui/molecules/types/picker.types'
import { useChooseAvatarPreset } from '@/hooks/account/useAvatarMutations'
import type { AvatarPanelProps } from '@/pages/account/profile/types'

/** Images intégrées : un choix parmi la liste fermée de l'application, enregistré dès qu'on le fait. */
export const AvatarPresetPanel = ({ profile, onNotice }: AvatarPanelProps): ReactElement => {
  const { t } = useTranslation('account')
  const choose = useChooseAvatarPreset()
  const options: AvatarPresetOption[] = AVATAR_PRESETS.map(
    (value: AvatarPreset): AvatarPresetOption => ({
      value,
      label: t(`profile.avatar.presets.${value}`),
    }),
  )
  const shown: AvatarPreset | null =
    choose.isPending && choose.variables !== undefined
      ? choose.variables
      : (profile.avatar.preset ?? null)

  return (
    <AvatarPresetPicker
      legend={t('profile.avatar.presetLegend')}
      options={options}
      value={profile.avatar.kind === 'preset' || choose.isPending ? shown : null}
      disabled={choose.isPending}
      onChange={(preset: AvatarPreset): void => {
        onNotice(null)
        choose.mutate(preset, {
          onSuccess: (): void => onNotice({ tone: 'ok', text: t('profile.avatar.presetSaved') }),
          onError: (): void => onNotice({ tone: 'danger', text: t('profile.avatar.failed') }),
        })
      }}
    />
  )
}
