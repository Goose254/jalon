// -- Imports bibliothèques --
import type { RefObject } from 'react'
import type { PermissionKey } from '@jalon/shared'

// -- Imports internes --
import type {
  CollabSession,
  CollabStatus,
  CollabStopReason,
  CollabUser,
} from '@/components/ui/organisms/types/pageEditor.types'

/** Valeur renvoyée par usePermissions */
export type UsePermissionsReturnValue = {
  /** Détermine si la personne connectée détient la permission à l'échelle de l'instance */
  hasInstancePermission: (key: PermissionKey) => boolean
  /** Détermine si la personne connectée détient toutes les clés d'instance (condition pour toucher aux administrateurs) */
  holdsEveryInstanceKey: boolean
}

/** Réglages du repère qui glisse sous l'élément actif d'un groupe */
export type SlidingMarkerOptions = {
  /** Conteneur positionné du repère : il porte les variables `--jl-marker-*` lues par le repère */
  container: RefObject<HTMLElement | null>
  /** Sélecteur de l'élément actif dans le conteneur */
  target: string
  /** Sélecteur des éléments dont la taille décale le repère ; ils sont observés */
  items: string
  /** Change quand l'élément actif ou l'ensemble des éléments change : le repère se replace alors, en glissant */
  watch: string
}

/** Réglages de la mesure des onglets qui tiennent dans une barre */
export type TabsFitOptions = {
  /** Barre qui donne la largeur disponible */
  bar: RefObject<HTMLElement | null>
  /** Rangée de mesure : tous les onglets, puis le bouton « Plus », à leur largeur naturelle */
  ghost: RefObject<HTMLElement | null>
  /** Nombre total d'onglets */
  count: number
  /** Rang de l'onglet actif, qui garde toujours sa place dans la barre ; -1 quand aucun ne l'est */
  active: number
}

/** Réglages de la mesure qui replie la recherche en bouton quand le fil d'Ariane manque de place */
export type SearchCollapseOptions = {
  /** Barre du haut : elle porte la recherche (`data-topbar="search"`) et le fil d'Ariane (`data-topbar="crumbs"`) */
  bar: RefObject<HTMLElement | null>
  /** Change quand les entrées du fil d'Ariane changent : la largeur du fil est alors mesurée de nouveau */
  watch: string
}

/** Valeur renvoyée par usePageCollab */
export type PageCollab = {
  /** Document et fournisseur ; nul tant que la connexion n'est pas ouverte */
  session: CollabSession | null
  status: CollabStatus
  /** Vrai quand le serveur n'accorde que la lecture */
  readOnly: boolean
  /** Vrai quand le droit d'écrire a été retiré pendant que la page était ouverte */
  downgraded: boolean
  /** Raison de l'arrêt de la connexion ; nulle tant qu'elle vit */
  stop: CollabStopReason | null
  /** Autres participants connectés */
  users: CollabUser[]
  /** Nombre de reprises de version que le serveur a signalées depuis l'ouverture de la page */
  restored: number
  /** Reprend la connexion après un arrêt */
  retry: () => void
}

/** Sélection de lignes d'une liste, par identifiant */
export type RowSelection = {
  /** Identifiants des lignes cochées parmi celles qui sont affichées */
  selected: ReadonlySet<string>
  count: number
  /** Vrai quand toutes les lignes affichées sont cochées */
  allOnPage: boolean
  /** Coche ou décoche une ligne ; `range` vrai : toute la plage depuis la dernière ligne touchée */
  toggle: (id: string, range: boolean) => void
  /** Coche toutes les lignes affichées, ou les décoche quand elles le sont toutes */
  togglePage: () => void
  clear: () => void
}
