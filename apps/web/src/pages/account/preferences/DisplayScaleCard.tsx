// -- Imports bibliothèques --
import type { ChangeEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { DENSITIES, FONT_SCALES } from '@jalon/shared'
import type { Density, FontScale } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { Card } from '@/components/ui/molecules/cards/Card'
import { CardBody } from '@/components/ui/molecules/cards/CardBody'
import classes from '@/pages/account/preferences/Preferences.module.css'
import type { PreferencesCardProps } from '@/pages/account/preferences/types'
import { useDisplayStore } from '@/store/useDisplayStore'
import type { DisplayState } from '@/types/shell/display.types'

/**
 * Taille du texte et densité de l'interface, avec un aperçu qui suit chaque choix à l'instant : l'aperçu lit les
 * mêmes jetons que le reste de l'application. Le choix vaut tout de suite sur ce navigateur et se retient sur le compte.
 */
export const DisplayScaleCard = ({ onChange }: PreferencesCardProps): ReactElement => {
  const { t } = useTranslation('account')
  const fontScale: FontScale = useDisplayStore((state: DisplayState): FontScale => state.fontScale)
  const density: Density = useDisplayStore((state: DisplayState): Density => state.density)
  const sizes: SelectOption[] = FONT_SCALES.map((value: FontScale): SelectOption => ({
    value,
    label: t(`preferences.scale.sizes.${value}`),
  }))
  const densities: SelectOption[] = DENSITIES.map((value: Density): SelectOption => ({
    value,
    label: t(`preferences.scale.densities.${value}`),
  }))

  return (
    <Card
      title={t('preferences.scale.title')}
      description={t('preferences.scale.description')}
    >
      <CardBody>
        <Box className={classes['fields']}>
          <SelectField
            label={t('preferences.scale.size')}
            options={sizes}
            value={fontScale}
            onChange={(event: ChangeEvent<HTMLSelectElement>): void => {
              const next = event.currentTarget.value as FontScale
              useDisplayStore.getState().setFontScale(next)
              onChange({ fontScale: next })
            }}
          />
          <SelectField
            label={t('preferences.scale.density')}
            options={densities}
            value={density}
            onChange={(event: ChangeEvent<HTMLSelectElement>): void => {
              const next = event.currentTarget.value as Density
              useDisplayStore.getState().setDensity(next)
              onChange({ density: next })
            }}
          />
        </Box>
        <Box
          className={classes['preview']}
          role="group"
          aria-label={t('preferences.scale.preview')}
        >
          <p className={classes['previewTitle']}>{t('preferences.scale.sampleTitle')}</p>
          <p className={classes['previewText']}>{t('preferences.scale.sampleText')}</p>
          <Box className={classes['previewActions']}>
            <PrimaryButton size="sm">{t('preferences.scale.samplePrimary')}</PrimaryButton>
            <SecondaryButton size="sm">{t('preferences.scale.sampleSecondary')}</SecondaryButton>
          </Box>
        </Box>
      </CardBody>
    </Card>
  )
}
