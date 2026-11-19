// -- Imports bibliothèques --
import type { ReactNode } from 'react'

// -- Imports internes --
import type { IconName } from '@/components/ui/atoms/types/icon.types'

/** Étape de la ligne de progression */
export type StepLineItem = {
  /** Titre de l'étape */
  title: string
  /** Précision sous le titre */
  description?: string
}

/** Propriétés de la ligne de progression */
export type StepLineProps = {
  /** Étapes, dans l'ordre */
  steps: readonly StepLineItem[]
  /** Rang de l'étape en cours, à partir de 1 */
  current: number
}

/** Option d'un filtre segmenté */
export type SegmentedFilterOption = {
  /** Valeur de l'option */
  value: string
  /** Libellé de l'option */
  label: string
  /** Nombre d'éléments correspondants, affiché après le libellé */
  count?: number
}

/** Propriétés du filtre segmenté */
export type SegmentedFilterProps = {
  /** Options, dans l'ordre */
  options: readonly SegmentedFilterOption[]
  /** Valeur sélectionnée */
  value: string
  /** Appelé avec la valeur choisie */
  onChange: (value: string) => void
  /** Libellé du groupe, lu par les lecteurs d'écran */
  label: string
}

/** Onglet avec compteur */
export type CounterTabItem = {
  /** Valeur de l'onglet */
  value: string
  /** Libellé de l'onglet */
  label: string
  /** Compteur affiché en pastille après le libellé */
  count?: number
  /** Contenu du panneau, affiché quand l'onglet est actif */
  panel?: ReactNode
}

/** Propriétés des onglets avec compteur */
export type CounterTabsProps = {
  /** Onglets, dans l'ordre */
  items: readonly CounterTabItem[]
  /** Valeur de l'onglet actif */
  value: string
  /** Appelé avec la valeur de l'onglet choisi */
  onChange: (value: string) => void
}

/** Propriétés du menu « Plus » des onglets */
export type TabsOverflowMenuProps = {
  /** Onglets qui ne tiennent pas dans la barre, dans l'ordre */
  items: readonly CounterTabItem[]
  /** Valeur de l'onglet actif */
  value: string
  /** Appelé avec la valeur de l'onglet choisi */
  onChange: (value: string) => void
}

/** Entrée d'une navigation verticale */
export type SubNavItem = {
  /** Valeur de l'entrée */
  value: string
  /** Libellé de l'entrée */
  label: string
  /** Adresse de l'entrée */
  to: string
}

/** Propriétés d'une navigation verticale à repère glissant */
export type SubNavProps = {
  /** Nom de la navigation, lu par les lecteurs d'écran */
  label: string
  /** Entrées, dans l'ordre */
  items: readonly SubNavItem[]
}

/** Propriétés d'un état vide */
export type EmptyStateProps = {
  /** Titre */
  title: string
  /** Phrase d'explication */
  description?: string
  /** Actions sous le texte */
  actions?: ReactNode
}

/** Propriétés du champ de copie */
export type CopyFieldProps = {
  /** Étiquette du champ */
  label: string
  /** Valeur à afficher et à copier */
  value: string
  /** Aide affichée sous le champ */
  hint?: string
}

/** Icône d'une entrée de navigation */
export type NavIconName = IconName

/** Propriétés de la poignée de redimensionnement d'un panneau */
export type ResizeHandleProps = {
  /** Largeur courante du panneau, en pixels */
  value: number
  /** Largeur minimale */
  min: number
  /** Largeur maximale */
  max: number
  /** Nom de la poignée, lu par les lecteurs d'écran */
  label: string
  /** Appelé avec la largeur demandée ; l'appelant la ramène dans les bornes */
  onChange: (width: number) => void
  /** Appelé au double clic ou à Entrée : rend la largeur de départ */
  onReset: () => void
}
