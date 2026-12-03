// -- Imports bibliothèques --
import { useTranslation } from 'react-i18next'
import { DENSITIES, FONT_SCALES } from '@jalon/shared'
import type { Density, FontScale } from '@jalon/shared'
import { useComputedColorScheme } from '@mantine/core'

// -- Imports internes --
import type { PaletteItem } from '@/components/ui/organisms/types/command.types'
import { useDisplayPreferences } from '@/hooks/account/useDisplayPreferences'
import { useDisplayStore } from '@/store/useDisplayStore'
import type { DisplayState } from '@/types/shell/display.types'

/** Voisin d'une valeur dans une liste fermée, `step` rangs plus loin ; rien au-delà des bouts. */
const neighbour = <Value extends string>(
  values: readonly Value[],
  current: Value,
  step: number,
): Value | null => values[values.indexOf(current) + step] ?? null

/**
 * Actions d'affichage de la palette : thème, taille du texte et densité. Chacune vaut aussitôt et se retient sur le
 * compte quand une personne est connectée ; une taille ou une densité déjà au bout de sa liste n'est pas proposée.
 */
export const useDisplayPaletteItems = (onClose: () => void): PaletteItem[] => {
  const { t } = useTranslation('overview')
  const scheme = useComputedColorScheme('light')
  const preferences = useDisplayPreferences()
  const fontScale: FontScale = useDisplayStore((state: DisplayState): FontScale => state.fontScale)
  const density: Density = useDisplayStore((state: DisplayState): Density => state.density)

  const larger: FontScale | null = neighbour(FONT_SCALES, fontScale, 1)
  const smaller: FontScale | null = neighbour(FONT_SCALES, fontScale, -1)
  const airier: Density | null = neighbour(DENSITIES, density, 1)
  const tighter: Density | null = neighbour(DENSITIES, density, -1)
  const act =
    (apply: () => void): (() => void) =>
    (): void => {
      apply()
      onClose()
    }

  return [
    {
      id: 'action:theme',
      group: 'action',
      label: t('palette.actions.theme'),
      icon: scheme === 'dark' ? 'sun' : 'moon',
      keywords: t('palette.keywords.theme'),
      run: act((): void => preferences.setTheme(scheme === 'dark' ? 'light' : 'dark')),
    },
    ...(larger === null
      ? []
      : [
          {
            id: 'action:text-larger',
            group: 'action',
            label: t('palette.actions.textLarger'),
            icon: 'doc',
            keywords: t('palette.keywords.text'),
            run: act((): void => preferences.setFontScale(larger)),
          } satisfies PaletteItem,
        ]),
    ...(smaller === null
      ? []
      : [
          {
            id: 'action:text-smaller',
            group: 'action',
            label: t('palette.actions.textSmaller'),
            icon: 'doc',
            keywords: t('palette.keywords.text'),
            run: act((): void => preferences.setFontScale(smaller)),
          } satisfies PaletteItem,
        ]),
    ...(airier === null
      ? []
      : [
          {
            id: 'action:density-airier',
            group: 'action',
            label: t('palette.actions.densityAirier'),
            icon: 'audit',
            keywords: t('palette.keywords.density'),
            run: act((): void => preferences.setDensity(airier)),
          } satisfies PaletteItem,
        ]),
    ...(tighter === null
      ? []
      : [
          {
            id: 'action:density-tighter',
            group: 'action',
            label: t('palette.actions.densityTighter'),
            icon: 'audit',
            keywords: t('palette.keywords.density'),
            run: act((): void => preferences.setDensity(tighter)),
          } satisfies PaletteItem,
        ]),
  ]
}
