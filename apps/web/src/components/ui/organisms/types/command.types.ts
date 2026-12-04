// -- Imports internes --
import type { IconName } from '@/components/ui/atoms/types/icon.types'

/** Rubrique d'un résultat de la palette : l'ordre d'affichage en dépend. */
export type PaletteGroup =
  'recent' | 'action' | 'section' | 'project' | 'ticket' | 'page' | 'choice'

/** Un résultat de la palette : ce qu'il montre, et ce qu'il fait quand on le choisit. */
export type PaletteItem = {
  id: string
  group: PaletteGroup
  label: string
  /** Précision à droite : la clé du projet, le statut, la touche d'un raccourci */
  hint?: string
  icon: IconName
  /** Texte additionnel sur lequel la saisie filtre */
  keywords?: string
  /** Choisit le résultat ; rend `false` pour laisser la palette ouverte (elle change de mode) */
  run: () => boolean | void
}

/** Ce que la palette fait : tout chercher, choisir un projet pour créer un ticket, choisir le statut d'un ticket. */
export type PaletteMode = 'all' | 'create' | 'status'

/** Propriétés de la palette. */
export type CommandPaletteProps = {
  /** Mode d'ouverture */
  initialMode: PaletteMode
  onClose: () => void
}

/** Propriétés de la liste de résultats. */
export type PaletteListProps = {
  items: readonly PaletteItem[]
  active: number
  listboxId: string
  optionId: (index: number) => string
  emptyText: string
  onChoose: (index: number) => void
  onHover: (index: number) => void
}

/** Propriétés de l'aide des raccourcis. */
export type ShortcutHelpProps = {
  opened: boolean
  onClose: () => void
  enabled: boolean
  onToggle: (enabled: boolean) => void
}

/** Propriétés de la boîte de choix du projet d'un nouveau ticket. */
export type QuickCreateDialogProps = {
  opened: boolean
  onClose: () => void
}

/** Un raccourci documenté : ses touches et ce qu'il fait. */
export type ShortcutDefinition = {
  id: 'palette' | 'search' | 'goHome' | 'goProjects' | 'goMine' | 'create' | 'assignToMe' | 'help'
  /** Touches dans l'ordre, séparées par « puis » quand c'est une séquence */
  keys: readonly string[]
  /** Vrai pour une séquence de touches successives (g puis a) */
  sequence: boolean
  /** Vrai pour un raccourci que l'interrupteur coupe ; Ctrl+K reste actif */
  single: boolean
}
