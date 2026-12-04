// -- Imports internes --
import type { ShortcutDefinition } from '@/components/ui/organisms/types/command.types'

/** Raccourcis documentés dans l'aide, dans l'ordre où elle les liste ; `id` est la clé de traduction du libellé. */
export const SHORTCUTS: readonly ShortcutDefinition[] = [
  { id: 'palette', keys: ['Ctrl/Cmd', 'K'], sequence: false, single: false },
  { id: 'search', keys: ['/'], sequence: false, single: false },
  { id: 'goHome', keys: ['g', 'a'], sequence: true, single: true },
  { id: 'goProjects', keys: ['g', 'p'], sequence: true, single: true },
  { id: 'goMine', keys: ['g', 't'], sequence: true, single: true },
  { id: 'create', keys: ['c'], sequence: false, single: true },
  { id: 'assignToMe', keys: ['i'], sequence: false, single: true },
  { id: 'help', keys: ['?'], sequence: false, single: true },
]

/** Délai en millisecondes pour compléter une séquence : passé ce délai, `g` est oublié. */
export const SEQUENCE_TIMEOUT_MS: number = 1500

/** Clé du stockage local de l'interrupteur des raccourcis d'une touche. */
export const SHORTCUTS_STORAGE_KEY: string = 'jalon.shortcuts'
