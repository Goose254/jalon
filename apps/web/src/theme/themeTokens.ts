// -- Imports bibliothèques --
import type { MantineColorsTuple } from '@mantine/core'

// -- Imports internes --
import type { CssVariables, SemanticColorName, SemanticColors } from '@/theme/types'

/** Préfixe des variables CSS du projet. */
export const CSS_PREFIX: string = '--jl-'

/** Convertit une taille en pixels en rem (base 16 px). */
export const toRem = (pixels: number): string => `${pixels / 16}rem`

/** Multiplicateur de la taille du texte, posé sur la racine par la préférence d'affichage (1 sans choix). */
export const TEXT_SCALE_VARIABLE: string = `${CSS_PREFIX}text-scale`

/** Multiplicateur de la densité (espacements), posé sur la racine par la préférence d'affichage (1 sans choix). */
export const SPACE_SCALE_VARIABLE: string = `${CSS_PREFIX}space-scale`

/** Taille en pixels, en rem, multipliée par une variable de la racine. */
const scaled = (pixels: number, variable: string): string =>
  `calc(${toRem(pixels)} * var(${variable}, 1))`

// -- Couleurs --

/** Nom de la palette marine (couleur de travail, action principale). */
export const BRAND_COLOR_NAME: string = 'jalon'

/** Palette marine, du plus clair au plus foncé. */
export const BRAND_PALETTE: MantineColorsTuple = [
  '#eef1fa',
  '#dce3f3',
  '#b9c6e8',
  '#92a6d6',
  '#6a84c0',
  '#4a68a8',
  '#34508c',
  '#27406f',
  '#1b2f58',
  '#121f3e',
]

/** Nom de la palette vermillon (signature : repères, focus, bandes). */
export const SIGNAL_COLOR_NAME: string = 'balise'

/** Palette vermillon, du plus clair au plus foncé. */
export const SIGNAL_PALETTE: MantineColorsTuple = [
  '#fff0ea',
  '#ffdccf',
  '#ffb9a1',
  '#ff9272',
  '#ff6a3d',
  '#e2501f',
  '#c43f14',
  '#a23311',
  '#7f290f',
  '#5e1f0b',
]

/** Palette sombre de Mantine : les surfaces profondes du thème sombre, du plus clair au plus foncé. */
export const DARK_PALETTE: MantineColorsTuple = [
  '#e9ebf1',
  '#c4cad6',
  '#a3aab8',
  '#7c8496',
  '#424a5c',
  '#2c3240',
  '#1e232e',
  '#12151c',
  '#0e1117',
  '#0b1020',
]

export const LIGHT_COLORS: SemanticColors = {
  bg: '#fbf9f5',
  surface: '#f4f1ea',
  raised: '#ffffff',
  border: '#e6e1d6',
  borderStrong: '#cfc8b9',
  text: '#1c2230',
  muted: '#5b6273',
  faint: '#8b8f9a',
  primary: '#1b2f58',
  primaryHover: '#121f3e',
  onPrimary: '#ffffff',
  link: '#27406f',
  ink: '#1b2f58',
  accent: '#e2501f',
  accentSoft: '#fdece4',
  accentText: '#b23a10',
  hover: '#efebe2',
  scrim: 'rgba(18, 31, 62, 0.38)',
  shadow: '0 12px 40px rgba(18, 31, 62, 0.16)',
  shadowSm: '0 1px 2px rgba(28, 34, 48, 0.06)',
  okText: '#17694b',
  okBg: '#e1f2ea',
  warnText: '#6f5200',
  warnBg: '#f8eecb',
  dangerText: '#b4163a',
  dangerBg: '#fbe8ed',
  dangerSolid: '#c2133f',
  dangerSolidHover: '#a30f35',
  neutralText: '#4f5667',
  neutralBg: '#ebe7de',
  infoText: '#27406f',
  infoBg: '#e4e9f5',
  // Teintes propres aux epics : un texte et un fond teinté, comme la palette commune.
  orangeText: '#9a5000',
  orangeBg: '#faebde',
  oliveText: '#596504',
  oliveBg: '#ecf0df',
  tealText: '#006c6a',
  tealBg: '#ddf3f2',
  skyText: '#006a94',
  skyBg: '#dff1fb',
  violetText: '#6c44a4',
  violetBg: '#f0ebfc',
  magentaText: '#96327f',
  magentaBg: '#f9e8f3',
  sideBg: '#16254a',
  path: '#b9b2a2',
}

export const DARK_COLORS: SemanticColors = {
  bg: '#12151c',
  surface: '#181c25',
  raised: '#1e232e',
  border: '#2c3240',
  borderStrong: '#424a5c',
  text: '#e9ebf1',
  muted: '#a3aab8',
  faint: '#7c8496',
  primary: '#b9c6f5',
  primaryHover: '#d0daf9',
  onPrimary: '#101830',
  link: '#9fb3f0',
  ink: '#e9ebf1',
  accent: '#ff6a3d',
  accentSoft: '#3a2119',
  accentText: '#ff8a63',
  hover: '#232937',
  scrim: 'rgba(5, 7, 12, 0.62)',
  shadow: '0 12px 40px rgba(0, 0, 0, 0.55)',
  shadowSm: '0 1px 2px rgba(0, 0, 0, 0.4)',
  okText: '#6fd3a4',
  okBg: '#153226',
  warnText: '#e6c15c',
  warnBg: '#34290f',
  dangerText: '#ff8fa6',
  dangerBg: '#3b1722',
  dangerSolid: '#c2133f',
  dangerSolidHover: '#a30f35',
  neutralText: '#b0b7c4',
  neutralBg: '#272c38',
  infoText: '#9fb3f0',
  infoBg: '#1c2540',
  orangeText: '#f6a65d',
  orangeBg: '#392310',
  oliveText: '#b6ca59',
  oliveBg: '#272c11',
  tealText: '#58d4d0',
  tealBg: '#04302f',
  skyText: '#6ac7f5',
  skyBg: '#0e2d3b',
  violetText: '#c0a2f5',
  violetBg: '#2c243c',
  magentaText: '#f192da',
  magentaBg: '#372031',
  sideBg: '#0b1020',
  path: '#4a5367',
}

/** Couleurs du panneau d'identité de la mise en page de connexion : identiques dans les deux thèmes. */
export const SIDE_PANEL_COLORS: Record<string, string> = {
  'side-text': '#f4efe6',
  'side-strong': '#ffffff',
  'side-muted': '#b8bfd2',
  'side-dim': '#8d96ad',
  'side-line': '#46506b',
  'side-accent': '#ff6a3d',
  'side-on-accent': '#1a0d06',
  'side-path': '#6b7696',
  'on-danger-solid': '#ffffff',
}

// -- Polices --

export const FONT_FAMILY: string =
  '"Inter Variable", "Inter", system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif'

export const HEADING_FONT_FAMILY: string =
  '"Bricolage Grotesque Variable", "Bricolage Grotesque", "Inter Variable", "Inter", system-ui, sans-serif'

export const MONO_FONT_FAMILY: string =
  'ui-monospace, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace'

// -- Formes --

export const DEFAULT_RADIUS: string = 'md'

/** Rayons : champs et boutons (md), cartes (lg), boîtes de dialogue (xl). */
export const RADII: Record<string, number> = { xs: 4, sm: 6, md: 10, lg: 16, xl: 18 }

/** Échelle d'espacement en huit pas, en pixels. */
export const SPACING_SCALE: readonly number[] = [4, 8, 12, 16, 24, 32, 48, 64]

// -- Échelle typographique (pixels) --
export const FONT_SIZES: Record<string, number> = {
  tag: 11.5,
  label: 12,
  badge: 12.5,
  caption: 13,
  hint: 13.5,
  small: 14,
  table: 14.5,
  body: 15,
  h3: 17,
  card: 19,
  h2: 22,
  empty: 28,
  auth: 32,
  page: 38,
}

// -- Dimensions des composants (pixels) --
export const SIZES: Record<string, number> = {
  'btn-h': 44,
  'btn-h-sm': 36,
  'btn-px': 22,
  'btn-px-sm': 16,
  'field-h': 46,
  'field-h-sm': 40,
  'field-icon-w': 42,
  'field-min-w': 168,
  'tile-min-w': 160,
  'column-min-w': 240,
  'code-h': 58,
  'row-h': 60,
  'row-h-audit': 56,
  'row-h-head': 46,
  'nav-w': 248,
  'nav-item-h': 42,
  'topbar-h': 68,
  'content-max': 896,
  'page-pad': 48,
  'page-pad-bottom': 48,
  'marker-thickness': 3,
  'settings-nav-w': 224,
  'panel-w': 620,
  'dialog-w': 520,
  'menu-w': 264,
  'search-w': 380,
  'avatar-h': 36,
  'avatar-lg': 56,
  'badge-h': 24,
  'form-max': 420,
  'card-pad': 28,
  'chart-h': 272,
  'chart-w': 896,
}

/** Dimensions qui ne suivent ni la taille du texte ni la densité : les filets. */
const FIXED_SIZES: readonly string[] = ['marker-thickness']

/** Dimensions qui sont des marges : elles suivent la densité. */
const SPACING_SIZES: readonly string[] = ['page-pad', 'page-pad-bottom', 'card-pad']

// -- Mouvement --
export const MOTION: Record<string, string> = {
  'dur-fast': '150ms',
  dur: '220ms',
  'dur-slow': '420ms',
  ease: 'cubic-bezier(0.2, 0.7, 0.2, 1)',
}

/** Nom en camelCase converti en kebab-case. */
const toKebab = (name: string): string =>
  name.replace(/[A-Z]/g, (letter: string): string => `-${letter.toLowerCase()}`)

/** Variables CSS d'un thème : une par rôle de couleur. */
export const toColorVariables = (colors: SemanticColors): CssVariables =>
  Object.fromEntries(
    (Object.keys(colors) as SemanticColorName[]).map(
      (name: SemanticColorName): [string, string] => [
        `${CSS_PREFIX}${toKebab(name)}`,
        colors[name],
      ],
    ),
  )

/** Variables CSS communes aux deux thèmes : polices, formes, espacement, échelle, dimensions, mouvement. */
export const toSharedVariables = (): CssVariables => {
  const variables: CssVariables = {
    [`${CSS_PREFIX}font-text`]: FONT_FAMILY,
    [`${CSS_PREFIX}font-display`]: HEADING_FONT_FAMILY,
    [`${CSS_PREFIX}font-mono`]: MONO_FONT_FAMILY,
    [`${CSS_PREFIX}radius`]: toRem(RADII['md'] ?? 10),
    [`${CSS_PREFIX}radius-lg`]: toRem(RADII['lg'] ?? 16),
    [`${CSS_PREFIX}radius-xl`]: toRem(RADII['xl'] ?? 18),
  }
  SPACING_SCALE.forEach((pixels: number, index: number): void => {
    variables[`${CSS_PREFIX}s${index + 1}`] = scaled(pixels, SPACE_SCALE_VARIABLE)
  })
  Object.entries(FONT_SIZES).forEach(([name, pixels]: [string, number]): void => {
    variables[`${CSS_PREFIX}fs-${name}`] = scaled(pixels, TEXT_SCALE_VARIABLE)
  })
  // Les dimensions des composants portent du texte : elles suivent la taille du texte ; les marges de page suivent
  // la densité, et les filets ne changent pas.
  Object.entries(SIZES).forEach(([name, pixels]: [string, number]): void => {
    variables[`${CSS_PREFIX}${name}`] = FIXED_SIZES.includes(name)
      ? toRem(pixels)
      : SPACING_SIZES.includes(name)
        ? scaled(pixels, SPACE_SCALE_VARIABLE)
        : scaled(pixels, TEXT_SCALE_VARIABLE)
  })
  variables[`${CSS_PREFIX}label-lh`] = '1.4'
  variables[`${CSS_PREFIX}field-label-h`] =
    `calc(var(${CSS_PREFIX}fs-small) * var(${CSS_PREFIX}label-lh) + var(${CSS_PREFIX}s2))`
  Object.entries(MOTION).forEach(([name, value]: [string, string]): void => {
    variables[`${CSS_PREFIX}${name}`] = value
  })
  Object.entries(SIDE_PANEL_COLORS).forEach(([name, value]: [string, string]): void => {
    variables[`${CSS_PREFIX}${name}`] = value
  })

  return variables
}
