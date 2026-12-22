// -- Imports bibliothèques --
import type { Document } from '@jalon/editor'
import type {
  AvatarRef,
  EpicColor,
  IssuePriority,
  IssueStatusCategory,
  SprintState,
  VersionState,
} from '@jalon/shared'

// -- Imports internes --
import type { ActorKind } from '@/types/shared/actor.types'

/** Référence à un compte ; `kind` vaut `service_account` pour une application, `guest` pour un invité */
export type UserRef = {
  id: string
  displayName: string
  kind?: ActorKind
  /** Avatar du compte ; absent, les initiales */
  avatar?: AvatarRef
}

/** Type d'un ticket tel qu'un ticket le porte */
export type IssueTypeRef = {
  id: string
  name: string
  /** Jeton de l'icône (`epic`, `story`, `task`, `bug` ou un jeton libre) */
  icon: string
  /** Jeton de la couleur */
  color: string
  isEpic: boolean
  /** Un ticket de ce type est une sous-tâche : il a un parent ordinaire */
  isSubtask: boolean
}

/** Statut d'un ticket */
export type IssueStatusRef = {
  id: string
  name: string
  category: IssueStatusCategory
}

/** Parent d'un ticket : son epic, ou le ticket dont il est une sous-tâche */
export type IssueParentRef = {
  id: string
  key: string
  number: number
  title: string
  /** Couleur de la pastille de l'epic parent ; nulle pour la pastille neutre */
  epicColor: EpicColor | null
}

/** Sprint d'un ticket */
export type IssueSprintRef = {
  id: string
  name: string
  state: SprintState
}

/** Version corrigée d'un ticket */
export type IssueVersionRef = {
  id: string
  name: string
  state: VersionState
}

/** Valeur d'un choix servie avec son libellé */
export type ChoiceValue = {
  id: string
  label: string
}

/** Valeur d'un champ personnalisé telle qu'un ticket la sert */
export type CustomValue = string | number | ChoiceValue | ChoiceValue[]

/** Ticket tel que l'API le sert */
export type Issue = {
  id: string
  /** Clé lisible, par exemple `ABC-12` */
  key: string
  number: number
  projectId: string
  type: IssueTypeRef
  status: IssueStatusRef
  priority: IssuePriority
  title: string
  description: Document | null
  reporter: UserRef | null
  assignee: UserRef | null
  parent: IssueParentRef | null
  /** Échéance au format `AAAA-MM-JJ` */
  dueDate: string | null
  /** Début au format `AAAA-MM-JJ` ; les epics s'en servent pour la feuille de route */
  startDate: string | null
  /** Rang du ticket dans son projet, ordonnable comme un texte */
  rank: string
  /** Points d'histoire ; nuls tant que le ticket n'est pas estimé */
  points: number | null
  /** Couleur de la pastille d'un epic ; toujours nulle pour un autre type */
  epicColor: EpicColor | null
  sprint: IssueSprintRef | null
  fixVersion: IssueVersionRef | null
  labels: string[]
  /** Valeurs des champs personnalisés par clé de champ */
  custom: Record<string, CustomValue>
  /** Incrémentée à chaque changement ; toute écriture la reprend */
  version: number
  createdAt: string
  updatedAt: string
  childCount: number
  /** Sous-tâches du ticket, et parmi elles celles dont le statut est terminé */
  subtaskCount: number
  subtaskDone: number
  commentCount: number
  attachmentCount: number
  linkCount: number
  watcherCount: number
  watching: boolean
  /** Date d'archivage ; nulle pour un ticket actif. Un ticket archivé est en lecture seule */
  archivedAt: string | null
  /** Qui l'a archivé ; nul pour l'archivage automatique */
  archivedBy: UserRef | null
}

/** Page de la liste des tickets */
export type IssuePage = {
  issues: Issue[]
  nextCursor: string | null
}

/** Tris offerts à la liste */
export type IssueSort =
  'created' | 'updated' | 'priority' | 'dueDate' | 'number' | 'rank' | 'points'

/** Sens d'un tri */
export type SortOrder = 'asc' | 'desc'

/**
 * Filtres et tri d'une liste, sous la forme que l'API et les filtres enregistrés partagent ; une valeur
 * absente ne filtre pas. `me` désigne la personne connectée, `none` l'absence de valeur.
 */
export type IssueFilters = {
  status?: string[]
  type?: string[]
  priority?: IssuePriority[]
  /** Identifiants de comptes, `me` ou `none` */
  assignee?: string[]
  /** Identifiants de comptes ou `me` */
  reporter?: string[]
  /** Le ticket doit porter toutes ces étiquettes */
  label?: string[]
  category?: IssueStatusCategory[]
  /** Projets d'une liste sur tous les projets lisibles */
  project?: string[]
  /** Epic ou ticket parent, ou `none` */
  parent?: string
  /** Vrai : garde les sous-tâches dans la liste, qui les masque sinon */
  subtasks?: boolean
  /** Vrai : les tickets qui ont des sous-tâches ; faux : ceux qui n'en ont pas */
  hasSubtasks?: boolean
  /** Échéance au plus égale à cette date (`AAAA-MM-JJ`) */
  dueBefore?: string
  /** Échéance au moins égale à cette date (`AAAA-MM-JJ`) */
  dueAfter?: string
  /** Dernière modification avant ce jour (`AAAA-MM-JJ`), à 00:00 UTC */
  updatedBefore?: string
  /** Sprints du projet, ou `none` pour un ticket sans sprint */
  sprint?: string[]
  /** Versions du projet, ou `none` pour un ticket sans version */
  version?: string[]
  /** Vrai : tickets estimés ; faux : tickets sans estimation */
  hasPoints?: boolean
  watching?: boolean
  /** Tickets archivés : `only` les seuls, `all` avec les autres ; absent, les tickets actifs */
  archived?: 'only' | 'all'
  /** Groupe du backlog (identifiant de sprint, `backlog` ou `all`) : les tickets que le backlog y range ; jamais dans l'adresse */
  backlog?: string
  /** Terminés avant cette date (`AAAA-MM-JJ`) : ce que la colonne terminée du tableau replie */
  doneBefore?: string
  q?: string
  sort?: IssueSort
  order?: SortOrder
  /** Valeur cherchée dans chaque champ personnalisé, par clé de champ */
  cf?: Record<string, string>
}

/** Corps de création d'un ticket */
export type CreateIssueInput = {
  typeId: string
  title: string
  description?: Document | null
  priority?: IssuePriority
  assigneeId?: string | null
  parentId?: string | null
  dueDate?: string | null
  startDate?: string | null
  points?: number | null
  epicColor?: EpicColor | null
  sprintId?: string | null
  fixVersionId?: string | null
  labels?: string[]
  custom?: Record<string, unknown>
}

/** Champs modifiables d'un ticket, sans la version */
export type IssuePatch = {
  typeId?: string
  title?: string
  description?: Document | null
  priority?: IssuePriority
  assigneeId?: string | null
  parentId?: string | null
  dueDate?: string | null
  startDate?: string | null
  points?: number | null
  epicColor?: EpicColor | null
  sprintId?: string | null
  fixVersionId?: string | null
  labels?: string[]
  custom?: Record<string, unknown>
}

/** Mouvement que la personne connectée peut faire sur un ticket */
export type Transition = {
  id: string
  name: string
  toStatus: IssueStatusRef
}

/**
 * Origine d'un changement ou d'un commentaire : une règle d'automatisation ou une récurrence (sans auteur), ou un
 * courriel reçu de son auteur
 */
export type ChangeOrigin =
  | { kind: 'rule'; rule: { id: string; name: string } }
  | { kind: 'recurrence'; recurrence: { id: string; name: string } }
  | { kind: 'mail' }

/** Changement d'un champ dans l'historique */
export type HistoryChange = {
  id: string
  /** `created`, `title`, `status`, `custom:<clé>`, `link`, `attachment`... */
  field: string
  before: unknown
  after: unknown
  actor: UserRef | null
  /** Présente pour un changement fait par une règle ou une récurrence, ou reçu par courriel */
  origin?: ChangeOrigin
  createdAt: string
}

/** Page de l'historique */
export type HistoryPage = {
  changes: HistoryChange[]
  nextCursor: string | null
}
