// -- Imports bibliothèques --
import { createTheme, type CSSVariablesResolver, type MantineThemeOverride } from '@mantine/core'

// -- Imports internes --
import {
  BRAND_COLOR_NAME,
  BRAND_PALETTE,
  CSS_PREFIX,
  DARK_COLORS,
  DARK_PALETTE,
  DEFAULT_RADIUS,
  FONT_FAMILY,
  FONT_SIZES,
  HEADING_FONT_FAMILY,
  LIGHT_COLORS,
  MONO_FONT_FAMILY,
  RADII,
  SIGNAL_COLOR_NAME,
  SIGNAL_PALETTE,
  toColorVariables,
  toRem,
  toSharedVariables,
} from '@/theme/themeTokens'
import type { CssVariables, SemanticColors } from '@/theme/types'

const cssVar = (name: string): string => `var(${CSS_PREFIX}${name})`

export const theme: MantineThemeOverride = createTheme({
  primaryColor: BRAND_COLOR_NAME,
  primaryShade: { light: 8, dark: 2 },
  colors: {
    [BRAND_COLOR_NAME]: BRAND_PALETTE,
    [SIGNAL_COLOR_NAME]: SIGNAL_PALETTE,
    dark: DARK_PALETTE,
  },
  fontFamily: FONT_FAMILY,
  fontFamilyMonospace: MONO_FONT_FAMILY,
  headings: {
    fontFamily: HEADING_FONT_FAMILY,
    fontWeight: '700',
    sizes: {
      h1: { fontSize: toRem(FONT_SIZES['page'] ?? 38), lineHeight: '1.1' },
      h2: { fontSize: toRem(FONT_SIZES['h2'] ?? 22), lineHeight: '1.2' },
      h3: { fontSize: toRem(FONT_SIZES['h3'] ?? 17), lineHeight: '1.3' },
    },
  },
  fontSizes: {
    xs: toRem(FONT_SIZES['caption'] ?? 13),
    sm: toRem(FONT_SIZES['small'] ?? 14),
    md: toRem(FONT_SIZES['body'] ?? 15),
    lg: toRem(FONT_SIZES['h3'] ?? 17),
    xl: toRem(FONT_SIZES['card'] ?? 19),
  },
  lineHeights: { xs: '1.4', sm: '1.4', md: '1.5', lg: '1.5', xl: '1.4' },
  spacing: {
    xs: cssVar('s2'),
    sm: cssVar('s3'),
    md: cssVar('s4'),
    lg: cssVar('s5'),
    xl: cssVar('s6'),
  },
  radius: Object.fromEntries(
    Object.entries(RADII).map(([name, pixels]: [string, number]): [string, string] => [
      name,
      toRem(pixels),
    ]),
  ),
  defaultRadius: DEFAULT_RADIUS,
  shadows: {
    xs: cssVar('shadow-sm'),
    sm: cssVar('shadow-sm'),
    md: cssVar('shadow'),
    lg: cssVar('shadow'),
    xl: cssVar('shadow'),
  },
  focusRing: 'never',
  respectReducedMotion: true,
  components: {
    Button: { defaultProps: { size: 'md' } },
  },
})

/** Pose les variables du projet et aligne celles de Mantine sur les surfaces et le texte du thème actif. */
export const cssVariablesResolver: CSSVariablesResolver = (): {
  variables: CssVariables
  light: CssVariables
  dark: CssVariables
} => {
  const mantineVariables = (colors: SemanticColors): CssVariables => ({
    '--mantine-color-body': colors.bg,
    '--mantine-color-text': colors.text,
    '--mantine-color-dimmed': colors.muted,
    '--mantine-color-placeholder': colors.faint,
    '--mantine-color-error': colors.dangerText,
    '--mantine-color-default': colors.raised,
    '--mantine-color-default-hover': colors.hover,
    '--mantine-color-default-color': colors.text,
    '--mantine-color-default-border': colors.borderStrong,
    '--mantine-color-anchor': colors.link,
  })

  return {
    variables: toSharedVariables(),
    light: { ...toColorVariables(LIGHT_COLORS), ...mantineVariables(LIGHT_COLORS) },
    dark: { ...toColorVariables(DARK_COLORS), ...mantineVariables(DARK_COLORS) },
  }
}
