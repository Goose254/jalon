// -- Imports bibliothèques --
import type {
  AvatarColor,
  AvatarPreset,
  EpicColor,
  PageIcon,
  PageIconColor,
  PageKind,
} from '@jalon/shared'

// -- Imports internes --
import type { AvatarPerson } from '@/components/ui/atoms/types/avatar.types'
import type { IconName } from '@/components/ui/atoms/types/icon.types'
import type { DirectoryGroup, DirectoryUser } from '@/types/directory/directory.types'
import type { UserRef } from '@/types/issues/issues.types'

/** Ligne proposée par un sélecteur */
export type PickerItem = {
  /** Identifiant de l'élément */
  id: string
  /** Texte principal (nom) */
  primary: string
  /** Texte secondaire (adresse, effectif) */
  secondary?: string
  /** Mention discrète qui suit le texte principal (« (moi) ») */
  hint?: string
  /** Le compte, pour son avatar ; absent (un groupe), les initiales du texte principal */
  person?: AvatarPerson
  /** Détermine si la ligne s'affiche sans avatar (« Non assigné ») */
  plain?: boolean
}

/** Propriétés d'une partie de ligne d'un sélecteur */
export type PickerItemPartProps = {
  /** Ligne affichée */
  item: PickerItem
  /** Détermine si une ligne sans compte montre les initiales de son texte principal */
  initials?: boolean
}

/** Textes d'un sélecteur */
export type PickerTexts = {
  placeholder: string
  /** Aide sous le champ ; absente, rien */
  hint?: string
  empty: string
  loading: string
  error: string
  clear: string
}

/** État de la recherche d'un sélecteur */
export type PickerStatus = 'idle' | 'loading' | 'error' | 'ready'

/** Propriétés du sélecteur générique : champ de recherche, liste d'options et élément choisi */
export type EntityPickerProps = {
  /** Étiquette du champ */
  label: string
  /** Détermine si l'étiquette n'est lue que par les lecteurs d'écran (la ligne qui l'entoure l'affiche déjà) */
  hideLabel?: boolean
  /** Textes d'aide et d'état */
  texts: PickerTexts
  /** Résultats de la recherche */
  items: readonly PickerItem[]
  /** Lignes proposées devant les résultats tant que rien n'est saisi (« Non assigné », la personne connectée) */
  pinned?: readonly PickerItem[]
  /** État de la recherche */
  status: PickerStatus
  /** Élément choisi ; nul tant que rien n'est choisi */
  value: PickerItem | null
  /** Texte saisi */
  search: string
  /** Appelé à chaque saisie */
  onSearch: (text: string) => void
  /** Appelé au choix d'une option */
  onSelect: (id: string) => void
  /** Appelé au retrait de l'élément choisi */
  onClear: () => void
  /** Appelé quand la liste se ferme sans choix (Échap, focus parti) */
  onDismiss?: () => void
  /** Icône du bouton de la ligne choisie ; la croix par défaut */
  clearIcon?: IconName
  /** Message d'erreur du champ */
  error?: string
  /** Détermine si le champ est désactivé */
  disabled?: boolean
  /** Détermine si le champ reçoit le focus à l'affichage */
  autoFocus?: boolean
}

/** Propriétés du sélecteur de personne */
export type UserPickerProps = {
  /** Étiquette du champ ; « Personne » par défaut */
  label?: string
  /** Personne choisie */
  value: DirectoryUser | null
  /** Appelé au choix ou au retrait d'une personne */
  onChange: (user: DirectoryUser | null) => void
  /** Message d'erreur du champ */
  error?: string
  /** Détermine si le champ est désactivé */
  disabled?: boolean
  /** Détermine si le champ reçoit le focus à l'affichage */
  autoFocus?: boolean
}

/** Propriétés du sélecteur de responsable d'un projet */
export type AssigneePickerProps = {
  /** Projet dont on cherche les personnes désignables */
  projectId: string
  /** Étiquette du champ */
  label: string
  /** Détermine si l'étiquette n'est lue que par les lecteurs d'écran */
  hideLabel?: boolean
  /** Identifiant du responsable choisi ; nul : personne */
  value: string | null
  /** Le responsable tel que la donnée le porte, pour l'afficher même hors de la page de personnes chargée */
  current?: UserRef | null
  /** La personne connectée à épingler en tête (« (moi) ») ; nulle quand elle n'est pas proposée */
  self: UserRef | null
  /** Libellé du choix « personne » ; absent, ce choix n'est pas proposé */
  unassignedLabel?: string
  /** Appelé au choix : la personne, ou nul pour personne */
  onChange: (person: UserRef | null) => void
  /** Détermine si le sélecteur s'ouvre directement sur la recherche (éditeur sur place) */
  startOpen?: boolean
  /** Message d'erreur du champ */
  error?: string
  /** Détermine si le champ est désactivé */
  disabled?: boolean
}

/** Propriétés du sélecteur de groupe */
export type GroupPickerProps = {
  /** Étiquette du champ ; « Groupe » par défaut */
  label?: string
  /** Groupe choisi */
  value: DirectoryGroup | null
  /** Appelé au choix ou au retrait d'un groupe */
  onChange: (group: DirectoryGroup | null) => void
  /** Message d'erreur du champ */
  error?: string
  /** Détermine si le champ est désactivé */
  disabled?: boolean
  /** Détermine si le champ reçoit le focus à l'affichage */
  autoFocus?: boolean
}

/** Choix d'icône et de couleur d'une page ou d'un dossier */
export type IconChoice = {
  icon: PageIcon | null
  color: PageIconColor | null
}

/** Propriétés du sélecteur d'icône d'une page ou d'un dossier */
export type IconPickerProps = {
  /** Genre : décide de l'icône par défaut affichée sur le bouton */
  kind: PageKind
  /** Choix courant */
  value: IconChoice
  /** Appelé à chaque choix ; `null` pour une valeur par défaut */
  onChange: (choice: IconChoice) => void
  /** Nom du bouton qui ouvre le sélecteur, lu par les lecteurs d'écran */
  label: string
  /** Détermine si le choix est désactivé : le bouton montre l'icône sans ouvrir le sélecteur */
  disabled?: boolean
}

/** Propriétés de la grille de pastilles d'une palette nommée */
export type ToneSwatchesProps<Color extends EpicColor> = {
  /** Nom du groupe, lu par les lecteurs d'écran */
  label: string
  /** Nom du choix sans couleur */
  noneLabel: string
  /** Couleurs proposées, dans l'ordre affiché après le choix sans couleur */
  colors: readonly Color[]
  /** Couleur choisie ; nulle pour aucune */
  value: Color | null
  /** Appelé au choix d'une pastille */
  onChange: (color: Color | null) => void
  /** Détermine si le choix est figé */
  disabled?: boolean
}

/** Propriétés du bouton qui montre une couleur et ouvre la grille de ses pastilles */
export type ToneSwatchButtonProps<Color extends EpicColor> = ToneSwatchesProps<Color> & {
  /** Nom du bouton, lu par les lecteurs d'écran ; la grille ouverte porte le même */
  buttonLabel: string
}

/** Une couleur d'avatar proposée, avec son nom lisible */
export type AvatarColorOption = {
  /** Nom de la couleur dans la palette du thème */
  value: AvatarColor
  /** Nom affiché aux lecteurs d'écran */
  label: string
}

/** Propriétés du choix de la couleur d'avatar */
export type AvatarColorPickerProps = {
  /** Titre du groupe de choix */
  legend: string
  /** Initiales montrées dans chaque pastille */
  initials: string
  /** Couleurs proposées, dans l'ordre */
  options: readonly AvatarColorOption[]
  /** Couleur courante, ou null : la couleur d'origine */
  value: AvatarColor | null
  /** Appelé au choix d'une couleur */
  onChange: (color: AvatarColor) => void
  /** Détermine si le choix est figé */
  disabled?: boolean
}

/** Une image intégrée proposée */
export type AvatarPresetOption = {
  /** Nom de l'image dans la liste fermée */
  value: AvatarPreset
  /** Libellé lu par les lecteurs d'écran */
  label: string
}

/** Propriétés du choix de l'image intégrée */
export type AvatarPresetPickerProps = {
  /** Titre du groupe de choix */
  legend: string
  /** Images proposées, dans l'ordre */
  options: readonly AvatarPresetOption[]
  /** Image courante, ou null : aucune */
  value: AvatarPreset | null
  /** Appelé au choix d'une image */
  onChange: (preset: AvatarPreset) => void
  /** Détermine si le choix est figé */
  disabled?: boolean
}
