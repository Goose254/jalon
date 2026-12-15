// -- Imports bibliothèques --
import type { Document } from '@jalon/editor'
import type { UseMutationResult } from '@tanstack/react-query'

// -- Imports internes --
import type {
  CreateIssueInput,
  Issue,
  IssueFilters,
  IssuePatch,
  UserRef,
} from '@/types/issues/issues.types'
import type {
  Attachment,
  Comment,
  CreateLinkInput,
  EditedComment,
  IssueLink,
} from '@/types/issues/related.types'

/** Création d'un ticket */
export type CreateIssueMutation = UseMutationResult<Issue, Error, CreateIssueInput>

/** Variables d'une modification : les champs changés et la version d'où la personne est partie */
export type UpdateIssueVariables = {
  patch: IssuePatch
  version: number
}

/** Variables d'un mouvement */
export type TransitionVariables = {
  transitionId: string
  version: number
  /** Fait passer aussi les sous-tâches ouvertes au statut terminé */
  confirmSubtasks?: boolean
}

/** Mutations sur un ticket */
export type IssueMutations = {
  update: UseMutationResult<Issue, Error, UpdateIssueVariables>
  transition: UseMutationResult<Issue, Error, TransitionVariables>
  remove: UseMutationResult<void, Error, void>
  watch: UseMutationResult<void, Error, boolean>
}

/** Variables de la modification d'un commentaire */
export type EditCommentVariables = {
  commentId: string
  body: Document
}

/** Variables de l'ajout d'un commentaire */
export type AddCommentVariables = {
  body: Document
  /** Vrai quand le commentaire est rendu lisible par les invités du ticket */
  guestVisible: boolean
}

/** Mutations sur les commentaires, les liens et les pièces jointes d'un ticket */
export type RelatedMutations = {
  addComment: UseMutationResult<Comment, Error, AddCommentVariables>
  editComment: UseMutationResult<EditedComment, Error, EditCommentVariables>
  removeComment: UseMutationResult<void, Error, string>
  addLink: UseMutationResult<IssueLink, Error, CreateLinkInput>
  removeLink: UseMutationResult<void, Error, string>
  removeAttachment: UseMutationResult<void, Error, string>
}

/** Résultat d'un envoi de pièce jointe, pour l'invalidation après coup */
export type UploadResult = Attachment

/** Filtres d'une liste portés par l'adresse, et leurs écritures */
export type IssueFiltersState = {
  /** Filtres effectifs : ceux de l'adresse sur les valeurs de départ */
  filters: IssueFilters
  /** Filtres que l'adresse porte seuls */
  explicit: IssueFilters
  /** Paramètres de l'adresse qui ne sont ni des filtres ni un tri */
  params: URLSearchParams
  /** Vrai quand l'adresse porte au moins un filtre, le tri exclu */
  active: boolean
  /** Change des filtres ; une valeur vide ou absente retire le filtre */
  patch: (change: Partial<IssueFilters>, params?: Record<string, string | null>) => void
  /** Remplace tous les filtres et tris par ceux donnés */
  replace: (filters: IssueFilters, params?: Record<string, string | null>) => void
  /** Retire tous les filtres et tris ; les paramètres hors filtres sont gardés */
  clear: () => void
}

/** Raccourci « M'assigner » d'un choix de responsable */
export type SelfAssignee = {
  /** La personne connectée, quand elle est désignable et n'est pas déjà le responsable ; nul sinon */
  person: UserRef | null
}

/** Personnes désignables d'un projet pour un texte donné */
export type ProjectPeople = {
  /** Personnes servies, cinquante au plus */
  people: UserRef[]
  /** Détermine si une liste a déjà été reçue */
  ready: boolean
  /** Détermine si la liste servie n'est pas encore celle du texte demandé */
  searching: boolean
  /** Détermine si la dernière requête a échoué */
  failed: boolean
}
