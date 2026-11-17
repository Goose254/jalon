// -- Imports internes --
import type { IssueFiltersState } from '@/hooks/issues/types'
import type { SavedFilter } from '@/types/filters/filters.types'
import type { FieldDefinition, Workflow } from '@/types/issues/definitions.types'
import type { Issue, IssueFilters, UserRef } from '@/types/issues/issues.types'
import type { Project } from '@/types/projects/projects.types'
import type { SprintChoice, Version } from '@/types/releases/releases.types'

/** Ce que les contrôles de filtres savent de la liste qu'ils pilotent */
export type FilterScope = {
  /** Projet de la liste ; nul pour la liste sur tous les projets */
  projectId: string | null
  /** Types et statuts du projet ; nuls sur tous les projets */
  workflow: Workflow | null
  /** Champs personnalisés du projet ; vides sur tous les projets */
  fields: readonly FieldDefinition[]
  /** Personnes que l'on peut choisir comme responsable ou déclarant */
  people: readonly UserRef[]
  /** Projets lisibles, pour la liste sur tous les projets */
  projects: readonly Project[]
  /** Vrai quand le projet travaille par sprints : le filtre par sprint n'existe qu'alors */
  sprintsEnabled?: boolean
  /** Vrai quand la personne gère les réglages du projet : elle peut partager et modifier un filtre partagé */
  canShare: boolean
  /** Tri de départ de la liste, quand l'adresse n'en porte pas */
  defaultSort: NonNullable<IssueFilters['sort']>
  /** Paramètres d'adresse à écrire avec un filtre enregistré qu'on applique (la vue d'une page, par exemple) */
  viewParams?: (filters: IssueFilters) => Record<string, string | null>
  filters: IssueFiltersState
}

/** Propriétés d'un composant de filtres qui ne dépend que de la liste */
export type ScopeProps = {
  scope: FilterScope
}

/** Propriétés du panneau « Plus de filtres » */
export type MoreFiltersPanelProps = ScopeProps & {
  opened: boolean
  onClose: () => void
}

/** Propriétés du contenu du panneau « Plus de filtres » */
export type MoreFiltersFieldsProps = ScopeProps & {
  onClose: () => void
}

/** Propriétés du contrôle d'un champ personnalisé comme filtre */
export type CustomFilterInputProps = {
  field: FieldDefinition
  /** Valeur cherchée ; vide quand le champ ne filtre pas */
  value: string
  onChange: (value: string) => void
}

/** Pastille d'un filtre actif */
export type FilterChip = {
  /** Clé unique de la pastille */
  key: string
  /** Texte de la pastille, par exemple « Statut : En cours » */
  text: string
  /** Changement de filtres qui retire cette pastille */
  remove: Partial<IssueFilters>
}

/** Ce qu'il faut pour nommer une valeur de filtre qui n'est qu'un identifiant */
export type ChipLookup = {
  workflow: Workflow | null
  fields: readonly FieldDefinition[]
  people: readonly UserRef[]
  projects: readonly Project[]
  epics: readonly Issue[]
  versions: readonly Version[]
  sprints: readonly SprintChoice[]
}

/** Texte traduit : clé de l'espace des tickets et valeurs à insérer */
export type ChipText = (key: string, values?: Record<string, string>) => string

/** Propriétés de la ligne des filtres actifs */
export type ActiveFiltersProps = ScopeProps & {
  /** Epics du projet, pour nommer le filtre d'epic */
  epics: readonly Issue[]
}

/** Propriétés de la boîte d'enregistrement d'un filtre */
export type SaveFilterDialogProps = ScopeProps & {
  opened: boolean
  onClose: () => void
}

/** Propriétés de la boîte de gestion des filtres */
export type ManageFiltersDialogProps = ScopeProps & {
  opened: boolean
  onClose: () => void
  filters: readonly SavedFilter[]
}

/** Propriétés d'une ligne de la boîte de gestion */
export type SavedFilterRowProps = ScopeProps & {
  filter: SavedFilter
}

/** Mode d'une ligne de la boîte de gestion : au repos, en train de renommer, ou en attente de la confirmation d'une suppression */
export type SavedFilterRowMode = 'idle' | 'rename' | 'delete'
