/** Action d'un menu */
export type ActionMenuItem = {
  /** Clé unique de l'action */
  key: string
  /** Libellé de l'action */
  label: string
  /** Appelé quand la personne choisit l'action */
  onSelect: () => void
  /** `danger` pour une action destructive */
  tone?: 'danger'
}

/** Propriétés du menu d'actions */
export type ActionMenuProps = {
  /** Nom du bouton qui ouvre le menu, lu par les lecteurs d'écran */
  label: string
  /** Actions, dans l'ordre */
  items: readonly ActionMenuItem[]
  /** `sm` : bouton d'icône compact, sans cadre, de la hauteur d'une ligne de texte (lignes d'arbre, de liste) */
  size?: 'sm' | 'md'
}

/** Choix d'un menu de sélection */
export type SelectMenuItem = {
  /** Clé unique du choix */
  key: string
  /** Libellé du choix */
  label: string
  /** Précision sous le libellé */
  description?: string
  /** Détermine si le choix est proposé mais non sélectionnable */
  disabled?: boolean
  /** Appelé quand la personne choisit */
  onSelect: () => void
}

/** Groupe de choix d'un menu de sélection, séparé du précédent par un filet */
export type SelectMenuGroup = {
  /** Clé unique du groupe */
  key: string
  /** Titre du groupe */
  label?: string
  /** Choix du groupe */
  items: readonly SelectMenuItem[]
  /** Texte affiché, désactivé, quand le groupe n'a aucun choix */
  emptyText?: string
}

/** Propriétés du menu de sélection */
export type SelectMenuProps = {
  /** Texte du bouton qui ouvre le menu */
  label: string
  /** Groupes de choix, dans l'ordre */
  groups: readonly SelectMenuGroup[]
}
