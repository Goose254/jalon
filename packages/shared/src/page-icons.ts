/*
 * Le catalogue des icônes d'une page ou d'un dossier, et des couleurs qu'on peut leur donner : des noms seulement.
 * Le serveur valide contre ces listes ; l'interface associe chaque nom à un tracé et chaque couleur à un jeton du thème.
 */

/** Les genres de page : un document qui s'ouvre dans l'éditeur, ou un dossier qui range d'autres pages. */
export const PAGE_KINDS = ['page', 'folder'] as const

export type PageKind = (typeof PAGE_KINDS)[number]

/** Les noms d'icônes autorisés. */
export const PAGE_ICONS = [
  'folder',
  'book',
  'rocket',
  'bug',
  'calendar',
  'shield',
  'lightbulb',
  'star',
  'flag',
  'target',
  'chart',
  'code',
  'database',
  'cloud',
  'globe',
  'key',
  'lock',
  'users',
  'user',
  'mail',
  'chat',
  'bell',
  'bookmark',
  'clipboard',
  'checklist',
  'settings',
  'wrench',
  'tag',
  'heart',
  'home',
  'image',
  'link',
  'map',
  'package',
  'puzzle',
  'search',
  'server',
  'terminal',
  'trophy',
  'bolt',
] as const

export type PageIcon = (typeof PAGE_ICONS)[number]

/** Les noms de couleurs autorisés : chacun désigne un jeton du thème. */
export const PAGE_ICON_COLORS = ['accent', 'info', 'ok', 'warn', 'danger', 'neutral'] as const

export type PageIconColor = (typeof PAGE_ICON_COLORS)[number]

export const isPageIcon = (value: unknown): value is PageIcon =>
  typeof value === 'string' && (PAGE_ICONS as readonly string[]).includes(value)

export const isPageIconColor = (value: unknown): value is PageIconColor =>
  typeof value === 'string' && (PAGE_ICON_COLORS as readonly string[]).includes(value)
