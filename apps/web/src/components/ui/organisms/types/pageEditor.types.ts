// -- Imports bibliothèques --
import type { AvatarRef, PageIcon, PageIconColor, PageKind } from '@jalon/shared'
import type { Editor } from '@tiptap/core'
import type { Awareness } from 'y-protocols/awareness'
import type { Doc } from 'yjs'

// -- Imports internes --
import type { EditorMember, IssueSuggestion } from '@/components/ui/organisms/types/editor.types'

/** État de la connexion de co-édition */
export type CollabStatus = 'connecting' | 'connected' | 'reconnecting' | 'offline' | 'stopped'

/** Raison pour laquelle la connexion ne se rétablit plus d'elle-même */
export type CollabStopReason = 'signin' | 'forbidden' | 'tooLarge' | 'unavailable'

/** Ce que les extensions de curseurs distants lisent du fournisseur */
export type CollabProvider = {
  awareness: Awareness | null
}

/** Participant connecté à la page */
export type CollabUser = {
  userId: string
  name: string
  color: string
  /** Avatar de la personne, tel que le serveur l'annonce ; absent, ses initiales */
  avatar?: AvatarRef
}

/** Ouverture d'une connexion de co-édition : le document partagé et le fournisseur qui le synchronise */
export type CollabSession = {
  ydoc: Doc
  provider: CollabProvider
}

/** Rappels que la connexion appelle selon ce que le serveur lui apprend */
export type CollabHandlers = {
  /** Le serveur a accepté la connexion ; `readOnly` dit si elle ne peut pas écrire */
  onAuthenticated: (readOnly: boolean) => void
  /** La liaison avec le serveur est établie (`true`) ou perdue (`false`) */
  onLink: (open: boolean) => void
  /** La connexion s'est fermée avec ce code */
  onClose: (code: number) => void
  /** Les tentatives de reconnexion sont épuisées */
  onGiveUp: () => void
  /** Les participants connectés ont changé */
  onUsers: (users: CollabUser[]) => void
  /** Le serveur signale qu'une version vient d'être restaurée sur la page */
  onRestored: () => void
}

/** Connexion ouverte : sa session et de quoi la piloter */
export type CollabConnection = {
  session: CollabSession
  /** Rouvre la liaison avec le serveur, avec un nouveau billet */
  reconnect: () => void
  /** Coupe la liaison sans la rouvrir d'elle-même */
  disconnect: () => void
  /** Ferme la connexion et libère le document */
  destroy: () => void
}

/** Identité du compte connecté, pour son curseur */
export type CollabIdentity = {
  userId: string
  name: string
}

/** Page que l'on peut citer : un titre et de quoi la reconnaître */
export type PageRefOption = {
  id: string
  title: string
}

/** Page citée résolue pour l'affichage d'une pastille */
export type ResolvedPageRef = {
  id: string
  title: string
  spaceKey: string
  /** Genre, icône et couleur de la page citée, pour la pastille */
  pageKind?: PageKind
  icon?: PageIcon | null
  iconColor?: PageIconColor | null
}

/** Ce dont le nœud de page citée a besoin : les propositions de `[[`, la résolution et l'ouverture d'une pastille */
export type PageRefOptions = {
  /** Pages proposées depuis une liste locale, filtrée par la saisie */
  getPages?: () => readonly PageRefOption[]
  /** Pages proposées par une recherche ; prend le pas sur `getPages` */
  searchPages?: (query: string) => Promise<PageRefOption[]>
  /** Résout une page citée ; nul quand elle est illisible ou inconnue */
  resolvePage: (pageId: string) => Promise<ResolvedPageRef | null>
  /** Ouvre une page citée */
  openPage: (page: ResolvedPageRef) => void
}

/** Ce que les extensions de page reçoivent de leur composant */
export type PageExtensionOptions = PageRefOptions & {
  /** Page dont les images sont servies */
  pageId: string
  getMembers: () => readonly EditorMember[]
  searchIssues: (query: string) => Promise<IssueSuggestion[]>
  getPages: () => readonly PageRefOption[]
  placeholder: string
  /** Adresse d'une image ; absente, la route d'image des membres */
  imageUrl?: (attachmentId: string) => string
}

/** Propriétés de l'éditeur collaboratif d'une page */
export type PageEditorProps = {
  pageId: string
  session: CollabSession
  identity: CollabIdentity
  /** Détermine si la saisie est permise : droit d'écriture, connexion établie, page non archivée */
  editable: boolean
  members: readonly EditorMember[]
  searchIssues?: (query: string) => Promise<IssueSuggestion[]>
  pages: readonly PageRefOption[]
  /** Change quand une version est restaurée : l'historique d'annulation est alors vidé */
  restoreCount: number
  /** Détermine si les outils de saisie sont affichés : la personne a le droit d'écrire sur une page vivante */
  canEdit: boolean
  /** Nom du champ pour les lecteurs d'écran */
  label: string
}

/** Propriétés de l'affichage en lecture seule d'un contenu de page */
export type PageContentViewProps = {
  pageId: string
  /** Document de page enregistré */
  content: unknown
  label: string
  /**
   * Adresse d'une image ; présente, l'aperçu ne demande rien d'autre au serveur : une référence de page n'est pas
   * résolue et reste son libellé
   */
  imageUrl?: (attachmentId: string) => string
}

/** Propriétés de la barre d'outils propre aux pages */
export type PageToolbarExtrasProps = {
  editor: Editor
  onPickImage: () => void
}

/** Propriétés de la barre de l'image sélectionnée */
export type ImageBarProps = {
  editor: Editor
}

/** Refus de l'envoi d'une image : un type que la page ne sait pas montrer, ou la réponse de l'API */
export type ImageUploadFailure = { kind: 'type' } | { kind: 'api'; error: unknown }

/** Valeur renvoyée par useImageUpload */
export type ImageUploadState = {
  failure: ImageUploadFailure | null
  /** Nombre d'envois en cours */
  pending: number
  upload: (files: readonly File[]) => Promise<void>
  dismiss: () => void
}

/** Clé du texte d'un refus d'envoi d'image */
export type ImageUploadErrorKey =
  'unsupported' | 'tooLarge' | 'limit' | 'forbidden' | 'archived' | 'generic'
