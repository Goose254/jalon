/** Rôles de couleur propres à un thème, clair ou sombre */
export type SemanticColorName =
  | 'bg'
  | 'surface'
  | 'raised'
  | 'border'
  | 'borderStrong'
  | 'text'
  | 'muted'
  | 'faint'
  | 'primary'
  | 'primaryHover'
  | 'onPrimary'
  | 'link'
  | 'ink'
  | 'accent'
  | 'accentSoft'
  | 'accentText'
  | 'hover'
  | 'scrim'
  | 'shadow'
  | 'shadowSm'
  | 'okText'
  | 'okBg'
  | 'warnText'
  | 'warnBg'
  | 'dangerText'
  | 'dangerBg'
  | 'dangerSolid'
  | 'dangerSolidHover'
  | 'neutralText'
  | 'neutralBg'
  | 'infoText'
  | 'infoBg'
  | 'sideBg'
  | 'path'

/** Valeurs des rôles de couleur d'un thème */
export type SemanticColors = Record<SemanticColorName, string>

/** Variables CSS : nom complet (`--jl-...`) vers valeur */
export type CssVariables = Record<string, string>
